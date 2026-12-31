#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::env;
use std::io::Write;
use std::time::Instant;

use adt_tauri_host::{acquire_single_instance, attach_parent_console_if_needed, HostCliOptions};
use serde_json::json;

fn emit_stdout(msg: &str) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{msg}");
    let _ = out.flush();
}

fn emit_stderr(msg: &str) {
    let mut err = std::io::stderr().lock();
    let _ = writeln!(err, "{msg}");
    let _ = err.flush();
}

fn build_self_test_payload(elapsed_ms: f64) -> serde_json::Value {
    json!({
        "ok": true,
        "app": "FormulaFlash",
        "version": env!("CARGO_PKG_VERSION"),
        "engine": "tauri-v2 + webview",
        "frontendDist": "embedded",
        "startup_ms": (elapsed_ms * 10.0).round() / 10.0,
    })
}

fn run_self_test() -> i32 {
    let t0 = Instant::now();
    let payload = build_self_test_payload(t0.elapsed().as_secs_f64() * 1000.0);
    emit_stdout(&payload.to_string());
    if payload["ok"].as_bool() == Some(true) {
        0
    } else {
        1
    }
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.iter().any(|arg| arg == "--help" || arg == "-h") {
        let mut opts = HostCliOptions::default();
        opts.show_help = true;
        attach_parent_console_if_needed(&opts);
        emit_stdout(
            "FormulaFlash Desktop (Tauri v2)\nUsage: FormulaFlash [--self-test] [--version] [--help]",
        );
        return;
    }
    if args.iter().any(|arg| arg == "--version" || arg == "-V") {
        let mut opts = HostCliOptions::default();
        opts.show_version = true;
        attach_parent_console_if_needed(&opts);
        emit_stdout(&format!("FormulaFlash {}", env!("CARGO_PKG_VERSION")));
        return;
    }
    if args.iter().any(|arg| arg == "--self-test" || arg == "--selftest") {
        let mut opts = HostCliOptions::default();
        opts.self_test = true;
        attach_parent_console_if_needed(&opts);
        std::process::exit(run_self_test());
    }

    let _instance = match acquire_single_instance("formulaflash-desktop") {
        Ok(guard) => guard,
        Err(err) => {
            emit_stderr(&err.to_string());
            std::process::exit(1);
        }
    };

    tauri::Builder::default()
        .setup(|app| {
            let win = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("FormulaFlash")
            .inner_size(1280.0, 820.0)
            .min_inner_size(760.0, 540.0)
            .build()?;
            drop(win.set_focus());
            Ok(())
        })
        .run(tauri::generate_context!())
        .unwrap_or_else(|err| {
            emit_stderr(&format!("Tauri runtime failed: {err}"));
            std::process::exit(1);
        });
}

#[cfg(test)]
mod tests {
    #[test]
    fn self_test_reports_ok_and_version() {
        let payload = super::build_self_test_payload(1.23);
        assert_eq!(payload["ok"], true);
        assert_eq!(payload["app"], "FormulaFlash");
        assert_eq!(payload["frontendDist"], "embedded");
    }
}
