//! STUDIÉ native shell.
//!
//! The application is local-first: all academic data lives in a SQLite
//! database inside the per-user app data directory. The frontend talks to it
//! through `tauri-plugin-sql`; schema migrations are versioned and applied by
//! the frontend data layer on startup (see `src/data/migrations.ts`).

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("error while running STUDIÉ");
}
