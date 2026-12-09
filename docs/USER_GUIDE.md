# Formula Flash User Guide

Welcome to the Formula Flash user guide! This document will walk you through how to create flashcard sets, use the math input features, study effectively, and manage your data.

## 1. Study Sets and Set Overview Page

Formula Flash includes two built-in fluid dynamics sets (**CFD: Complete Reference** with 399 cards and **CFD Basics: Space & Propulsion** with 64 cards), lets you add any of 8 opt-in STEM starter decks (127 cards) via **Add a starter deck**, and lets you create or import unlimited custom sets.

### Opening a Set Page
Click any study set on **Home** (or choose **All Sets** in the sidebar) to open that set's dedicated Set Overview page:
- View mastery readiness, term counts, and isolated glossary symbol count.
- Launch **Flashcards**, **Learn**, **Write Recall**, or **Progress** directly from the mode cards.
- Practice inside the embedded **Flashcard Preview** carousel (flip, star, step through cards, or expand full screen).
- Filter terms by mastery stage (**New**, **Still learning**, **Almost done**, **Mastered**, or **Starred**) using the filter pills.
- Click **Edit Info** to rename the set or update its subject category, or **Delete** when multiple sets exist.
- Search, filter by topic, star, paginate, edit, or delete individual cards inside **Terms in this Set**.

### Theme & Navigation
- Use the collapsible left sidebar on desktop (or the bottom navigation bar on mobile) to switch between **Home**, **Set Overview**, **Flashcards**, **Learn**, and **Progress**.
- Toggle between the default **Light Mode** and dark navy **Dark Mode** directly from the sidebar footer or inside **Settings**.

### Creating a New Set
1. On the home screen, click **+ Create New Set**.
2. Give your set a descriptive title (e.g., "Compressible Flow" or "Navier-Stokes Midterm").
3. The app opens your new Set page where you can click **+ Add Card** or **Import Cards**.

### Adding Cards
1. Inside the Set page or top bar, click **+ Add Card**.
2. **Front:** Type the question or prompt. You can insert inline math by wrapping it in standard LaTeX delimiters or by focusing a math field.
3. **Back (Answer):** Enter the expected answer. For math formulas, use the dedicated math field.
4. **Card Types:** Select Math, Text, Numeric, or Cloze card types as needed.

## 2. Study Order (Shuffle Default & Ordered Mode)

By default, Flashcards and Learn sessions shuffle cards automatically so you practice direct formula recall independently of list position.

- Open **Settings** -> **Study Order** to switch between **Shuffled (Default)** and **Ordered**.
- You can also click the **Order: Shuffled / Order: Ordered** toggle (or **Reshuffle**) directly in the study workspace toolbar.

## 3. Using LaTeX Math

Formula Flash has deep integration with MathLive and KaTeX to render and input mathematical formulas.

### The Virtual Math Keyboard
When you focus on a math field (indicated by the math styling), a virtual math keyboard will appear on touch devices. It provides easy access to:
- Fractions, roots, and exponents.
- Greek letters (e.g., $\alpha, \beta, \gamma$).
- Trigonometric functions and common symbols.

### Direct LaTeX Input
If you are comfortable with LaTeX, you can type it directly into a math field. For example:
- Type `\sqrt` and hit space to create a square root.
- Type `\frac` to create a fraction.
- Use `^` for superscripts (exponents) and `_` for subscripts.

The app's algebraic engine will evaluate the math you enter. This means that if the answer is $x + y$, the engine will correctly mark $y + x$ as correct!

## 4. Study Modes

Formula Flash offers multiple ways to review your cards.

### Flashcards (Standard & Track Progress Modes)
A fast flip-and-sort review mode.
- Click the card or press **Space** to flip between prompt and equation.
- Toggle **Track progress** on to sort cards into **Still learning** (press **1**) and **Know** (press **2**) piles, or toggle **Starred** to focus on flagged terms (**S** to star/unstar, **Left/Right** arrows to navigate).

### Learn Mode (Four Mastery Levels)
The adaptive learn mode tracks four mastery levels per card and tests you interactively.
- You must actively type in the answer.
- For math answers, use the math keyboard or LaTeX.
- The computer algebra system checks your answer for true mathematical equivalence, and asks you to grade yourself when equivalence cannot be decided automatically.
- Missed cards drop down in mastery level so they stay in rotation until mastered.

## 5. Export & Import

You can easily share your sets with friends or backup your data.

### Exporting a Set
1. Go to the set view (click on a set from the home screen).
2. Click the **Export** button (usually in the menu or action bar).
3. The set will be downloaded as a `.flashset` file. This is a portable bundle containing your cards and metadata.

### Importing a Set
1. On the home screen, find the **Import** option.
2. Select a `.flashset` file from your device.
3. The set will be instantly imported into your library and ready to study.

## Related Documentation

- [Project Overview](../README.md)
- [Desktop Installation Guide](INSTALLATION.md)
- [Android APK Installation Guide](APK_INSTALLATION.md)
- [Frequently Asked Questions](FAQ.md)
- [Expression Language](EXPRESSION_LANGUAGE.md)
- [Developer Guide](DEVELOPMENT.md)
- [Security Policy](../SECURITY.md)
