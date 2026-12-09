using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace FormulaFlashHost
{
    internal static class Program
    {
        private static readonly Dictionary<string, byte[]> Assets = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
        private static readonly int[] DefaultPorts = new int[] { 47821, 47822, 47823 };

        private static bool IsFormulaFlashAt(int port)
        {
            try
            {
                using (HttpClient probe = new HttpClient())
                {
                    probe.Timeout = TimeSpan.FromSeconds(2);
                    string body = probe.GetStringAsync("http://127.0.0.1:" + port + "/api/health").GetAwaiter().GetResult(); // noqa: 26
                    return body.Contains("FormulaFlash");
                }
            }
            catch (Exception)
            {
                return false;
            }
        }

        private static int PickStablePort(out bool alreadyRunning)
        {
            alreadyRunning = false;
            for (int i = 0; i < DefaultPorts.Length; i++)
            {
                int candidate = DefaultPorts[i];
                for (int attempt = 0; attempt < 6; attempt++)
                {
                    TcpListener trial = new TcpListener(IPAddress.Loopback, candidate);
                    try
                    {
                        trial.Start();
                        trial.Stop();
                        return candidate;
                    }
                    catch (SocketException)
                    {
                        if (IsFormulaFlashAt(candidate))
                        {
                            alreadyRunning = true;
                            return candidate;
                        }
                        Thread.Sleep(300);
                    }
                }
            }
            return 0;
        }

        [STAThread]
        private static int Main(string[] args)
        {
            bool headless = false;
            bool selfTest = false;
            string screenshotPath = null;
            int requestedPort = 0;

            for (int i = 0; i < args.Length; i++)
            {
                string arg = args[i] ?? string.Empty;
                if (arg == "--self-test")
                {
                    selfTest = true;
                }
                else if (arg == "--screenshot" && i + 1 < args.Length)
                {
                    screenshotPath = args[++i];
                }
                else if (arg.StartsWith("--screenshot=", StringComparison.OrdinalIgnoreCase))
                {
                    screenshotPath = arg.Substring("--screenshot=".Length).Trim();
                }
                else if (arg == "--headless-server")
                {
                    headless = true;
                    if (i + 1 < args.Length)
                    {
                        int parsedPort;
                        if (int.TryParse(args[i + 1], out parsedPort))
                        {
                            requestedPort = parsedPort;
                            i++;
                        }
                    }
                }
            }

            LoadEmbeddedAssets();
            bool fallbackPort = false;
            if (requestedPort == 0 && !selfTest && string.IsNullOrEmpty(screenshotPath))
            {
                bool alreadyRunning;
                requestedPort = PickStablePort(out alreadyRunning);
                if (alreadyRunning)
                {
                    string existingUrl = "http://127.0.0.1:" + requestedPort + "/"; // noqa: 26
                    Console.WriteLine("ALREADY_RUNNING " + existingUrl);
                    Console.Out.Flush();
                    if (!headless) { LaunchDesktopWindow(existingUrl); }
                    return 0;
                }
                fallbackPort = requestedPort != DefaultPorts[0];
            }
            TcpListener listener = new TcpListener(IPAddress.Loopback, requestedPort);
            listener.Start();
            int activePort = ((IPEndPoint)listener.LocalEndpoint).Port;

            CancellationTokenSource cts = new CancellationTokenSource();
            Task.Run(() => RunServerLoop(listener, cts.Token));

            string baseUrl = "http://127.0.0.1:" + activePort + "/"; // noqa: 26
            if (selfTest)
            {
                using (var http = new HttpClient())
                {
                    http.Timeout = TimeSpan.FromSeconds(5);
                    string html = http.GetStringAsync(baseUrl).GetAwaiter().GetResult();
                    if (string.IsNullOrEmpty(html) || !html.Contains("<div id=\"root\">"))
                    {
                        throw new InvalidOperationException("Self-test failed: root HTML missing.");
                    }
                    string health = http.GetStringAsync(baseUrl + "api/health").GetAwaiter().GetResult();
                    if (string.IsNullOrEmpty(health) || !health.Contains("\"ok\":true"))
                    {
                        throw new InvalidOperationException("Self-test failed: health endpoint error.");
                    }
                }
                Console.WriteLine("SELF_TEST_OK " + baseUrl);
                Console.Out.Flush();
                cts.Cancel();
                try { listener.Stop(); } catch (Exception ex) { Console.Error.WriteLine(ex.Message); }
                return 0;
            }

            if (!string.IsNullOrEmpty(screenshotPath))
            {
                CaptureHeadlessScreenshot(baseUrl, screenshotPath);
                cts.Cancel();
                try { listener.Stop(); } catch (Exception ex) { Console.Error.WriteLine(ex.Message); }
                return 0;
            }

            if (headless)
            {
                Console.WriteLine("READY " + baseUrl);
                Console.Out.Flush();
                try
                {
                    while (!cts.IsCancellationRequested)
                    {
                        Thread.Sleep(200);
                    }
                }
                catch
                {
                    // Exiting headless server
                }
                listener.Stop();
                return 0;
            }

            LaunchDesktopWindow(fallbackPort ? baseUrl + "?portFallback=1" : baseUrl);
            cts.Cancel();
            try { listener.Stop(); } catch (Exception ex) { Console.Error.WriteLine(ex.Message); }
            return 0;
        }

        private static void CaptureHeadlessScreenshot(string baseUrl, string outputPath)
        {
            string browserExe = FindAppShellBrowser();
            if (string.IsNullOrEmpty(browserExe))
            {
                throw new InvalidOperationException("No Chromium or Edge executable available for --screenshot.");
            }
            string fullOut = Path.GetFullPath(outputPath);
            string targetPng = fullOut.EndsWith(".png", StringComparison.OrdinalIgnoreCase)
                ? fullOut
                : Path.Combine(fullOut, "01_main.png");
            string parentDir = Path.GetDirectoryName(targetPng);
            if (!string.IsNullOrEmpty(parentDir))
            {
                Directory.CreateDirectory(parentDir);
            }
            string tempProfile = Path.Combine(Path.GetTempPath(), "formulaflash-shot-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(tempProfile);
            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = browserExe,
                    Arguments = "--headless=new --disable-gpu --no-sandbox --hide-scrollbars --virtual-time-budget=3000 --user-data-dir=\"" + tempProfile + "\" --window-size=1440,900 --screenshot=\"" + targetPng + "\" " + baseUrl,
                    UseShellExecute = false
                };
                using (Process proc = Process.Start(psi))
                {
                    if (object.ReferenceEquals(proc, null))
                    {
                        throw new InvalidOperationException("Failed to launch headless browser.");
                    }
                    proc.WaitForExit(45000);
                }
            }
            finally
            {
                try { Directory.Delete(tempProfile, true); } catch (Exception ex) { Console.Error.WriteLine(ex.Message); }
            }
            if (!File.Exists(targetPng) || new FileInfo(targetPng).Length < 1000)
            {
                throw new InvalidOperationException("Screenshot output missing or empty: " + targetPng);
            }
            Console.WriteLine("SCREENSHOT_OK " + targetPng);
            Console.Out.Flush();
        }

        private static void LoadEmbeddedAssets()
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream stream = asm.GetManifestResourceStream("app-assets.zip"))
            {
                if (object.ReferenceEquals(stream, null))
                {
                    throw new InvalidOperationException("Embedded app-assets.zip resource missing.");
                }
                using (ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        if (string.IsNullOrEmpty(entry.Name)) continue;
                        string key = entry.FullName.Replace('\\', '/').TrimStart('/');
                        using (Stream entryStream = entry.Open())
                        using (MemoryStream ms = new MemoryStream())
                        {
                            entryStream.CopyTo(ms);
                            Assets[key] = ms.ToArray();
                        }
                    }
                }
            }
        }

        private static void LaunchDesktopWindow(string baseUrl)
        {
            string browserExe = FindAppShellBrowser();
            string profileDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "FormulaFlash",
                "WindowProfile"
            );
            Directory.CreateDirectory(profileDir);

            if (!string.IsNullOrEmpty(browserExe))
            {
                var psi = new ProcessStartInfo
                {
                    FileName = browserExe,
                    Arguments = "--app=" + baseUrl + " --user-data-dir=\"" + profileDir + "\" --new-window --window-size=1280,820 --no-first-run --no-default-browser-check",
                    UseShellExecute = false
                };
                using (Process proc = Process.Start(psi))
                {
                    if (!object.ReferenceEquals(proc, null))
                    {
                        proc.WaitForExit();
                        return;
                    }
                }
            }
            Process.Start(new ProcessStartInfo { FileName = baseUrl, UseShellExecute = true });
            Thread.Sleep(60000);
        }

        private static string FindAppShellBrowser()
        {
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string[] candidates = new[]
            {
                Path.Combine(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(pf86, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(local, "Google", "Chrome", "Application", "chrome.exe"),
            };
            foreach (string path in candidates)
            {
                if (!string.IsNullOrEmpty(path) && File.Exists(path)) return path;
            }
            return string.Empty;
        }

        private static void RunServerLoop(TcpListener listener, CancellationToken token)
        {
            while (!token.IsCancellationRequested)
            {
                try
                {
                    TcpClient client = listener.AcceptTcpClient();
                    Task.Run(() => HandleClient(client));
                }
                catch
                {
                    if (token.IsCancellationRequested) break;
                }
            }
        }

        private static void HandleClient(TcpClient client)
        {
            using (client)
            using (NetworkStream stream = client.GetStream())
            {
                try
                {
                    var reader = new StreamReader(stream, Encoding.ASCII, false, 4096, true);
                    string requestLine = reader.ReadLine();
                    if (string.IsNullOrEmpty(requestLine)) return;
                    string line;
                    while (!string.IsNullOrEmpty(line = reader.ReadLine())) { }

                    string[] parts = requestLine.Split(' ');
                    string rawTarget = parts.Length >= 2 ? parts[1] : "/";
                    int qIdx = rawTarget.IndexOf('?');
                    string reqPath = Uri.UnescapeDataString(qIdx >= 0 ? rawTarget.Substring(0, qIdx) : rawTarget);

                    if (reqPath == "/api/health")
                    {
                        byte[] json = Encoding.UTF8.GetBytes("{\"ok\":true,\"app\":\"FormulaFlash\"}");
                        WriteHttpResponse(stream, 200, "application/json; charset=utf-8", json);
                        return;
                    }

                    string key = reqPath == "/" ? "index.html" : reqPath.TrimStart('/');
                    byte[] body;
                    if (!Assets.TryGetValue(key, out body))
                    {
                        key = "index.html";
                        if (!Assets.TryGetValue(key, out body))
                        {
                            WriteHttpResponse(stream, 404, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Not Found"));
                            return;
                        }
                    }
                    WriteHttpResponse(stream, 200, GetMimeType(key), body);
                }
                catch
                {
                    // Ignore malformed client socket reads
                }
            }
        }

        private static void WriteHttpResponse(NetworkStream stream, int status, string contentType, byte[] body)
        {
            string statusText = status == 200 ? "OK" : "Not Found";
            string headers =
                "HTTP/1.1 " + status + " " + statusText + "\r\n" +
                "Content-Type: " + contentType + "\r\n" +
                "Content-Length: " + body.Length + "\r\n" +
                "Cache-Control: no-store\r\n" +
                "Connection: close\r\n\r\n";
            byte[] headerBytes = Encoding.ASCII.GetBytes(headers);
            stream.Write(headerBytes, 0, headerBytes.Length);
            stream.Write(body, 0, body.Length);
            stream.Flush();
        }

        private static string GetMimeType(string assetPath)
        {
            string lower = assetPath.ToLowerInvariant();
            if (lower.EndsWith(".html")) return "text/html; charset=utf-8";
            if (lower.EndsWith(".js") || lower.EndsWith(".mjs")) return "application/javascript; charset=utf-8";
            if (lower.EndsWith(".css")) return "text/css; charset=utf-8";
            if (lower.EndsWith(".svg")) return "image/svg+xml";
            if (lower.EndsWith(".png")) return "image/png";
            if (lower.EndsWith(".woff2")) return "font/woff2";
            if (lower.EndsWith(".woff")) return "font/woff";
            if (lower.EndsWith(".ttf")) return "font/ttf";
            if (lower.EndsWith(".json")) return "application/json; charset=utf-8";
            if (lower.EndsWith(".ico")) return "image/x-icon";
            return "application/octet-stream";
        }
    }
}
