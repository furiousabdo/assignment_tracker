//! STUDIÉ native shell.
//!
//! The application is local-first: all academic data lives in a SQLite
//! database inside the per-user app config directory. The frontend talks to it
//! through `tauri-plugin-sql`; schema migrations are versioned and applied by
//! the frontend data layer on startup (see `src/data/migrations.ts`).

use serde::Deserialize;
use serde_json::Value;
use tauri::{AppHandle, State};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_sql::{DbInstances, DbPool};

/// The only database the frontend may run batches against.
const DB_URL: &str = "sqlite:studie.db";

#[derive(Deserialize)]
struct Statement {
    sql: String,
    #[serde(default)]
    params: Vec<Value>,
}

/// Runs every statement inside one transaction: all of them apply or none do.
///
/// The SQL plugin hands each call a pooled connection, so `BEGIN`/`COMMIT`
/// cannot be issued from the frontend. Migrations and backup restores need
/// atomicity, which this command provides on the plugin's own pool.
#[tauri::command]
async fn execute_batch(
    instances: State<'_, DbInstances>,
    statements: Vec<Statement>,
) -> Result<(), String> {
    let instances = instances.0.read().await;
    let DbPool::Sqlite(pool) = instances
        .get(DB_URL)
        .ok_or_else(|| "The database is not open.".to_string())?;

    // Dropping an uncommitted transaction rolls it back.
    let mut tx = pool.begin().await.map_err(|e| e.to_string())?;
    for statement in statements {
        let mut query = sqlx::query(sqlx::AssertSqlSafe(statement.sql));
        for value in statement.params {
            query = match value {
                Value::Null => query.bind(None::<String>),
                Value::Bool(b) => query.bind(b),
                Value::Number(n) => match n.as_i64() {
                    Some(i) => query.bind(i),
                    None => query.bind(n.as_f64().unwrap_or_default()),
                },
                Value::String(s) => query.bind(s),
                other => query.bind(other.to_string()),
            };
        }
        query.execute(&mut *tx).await.map_err(|e| e.to_string())?;
    }
    tx.commit().await.map_err(|e| e.to_string())
}

/// The identity Windows gave this app, when it was installed from an MSIX
/// package such as the Microsoft Store version. `None` for the normal installer.
#[cfg(windows)]
fn package_app_id() -> Option<String> {
    use windows_sys::Win32::{
        Foundation::ERROR_SUCCESS, Storage::Packaging::Appx::GetCurrentApplicationUserModelId,
    };

    // Longer than APPLICATION_USER_MODEL_ID_MAX_LENGTH (130), terminator included.
    let mut buffer = [0u16; 256];
    let mut length = buffer.len() as u32;
    // SAFETY: `length` holds the buffer's capacity in UTF-16 units, and Windows
    // writes at most that many.
    let result = unsafe { GetCurrentApplicationUserModelId(&mut length, buffer.as_mut_ptr()) };
    if result != ERROR_SUCCESS {
        return None;
    }
    let end = buffer.iter().position(|&unit| unit == 0)?;
    Some(String::from_utf16_lossy(&buffer[..end]))
}

/// Shows a desktop notification.
///
/// The notification plugin identifies the app by its bundle identifier. Windows
/// drops notifications sent that way from a packaged app, which has to use the
/// identity of its package instead.
#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) -> Result<(), String> {
    #[cfg(windows)]
    if let Some(id) = package_app_id() {
        return tauri_winrt_notification::Toast::new(&id)
            .title(&title)
            .text1(&body)
            .show()
            .map_err(|e| e.to_string());
    }

    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| e.to_string())
}

/// Matches the outline that Windows 11 draws around the frameless window to the
/// theme, and asks for rounded corners. Earlier versions ignore both.
#[tauri::command]
fn set_window_border(window: tauri::WebviewWindow, color: tauri::utils::config::Color) {
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        use windows_sys::Win32::Graphics::Dwm::{
            DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_WINDOW_CORNER_PREFERENCE,
            DWMWCP_ROUND,
        };

        // COLORREF is 0x00BBGGRR.
        let border = u32::from_le_bytes([color.0, color.1, color.2, 0]);
        let corners = DWMWCP_ROUND as u32;
        for (attribute, value) in [
            (DWMWA_BORDER_COLOR, &border),
            (DWMWA_WINDOW_CORNER_PREFERENCE, &corners),
        ] {
            // SAFETY: both attributes take a pointer to a 32-bit value.
            unsafe {
                DwmSetWindowAttribute(hwnd.0 as _, attribute as u32, (value as *const u32).cast(), 4);
            }
        }
    }
    #[cfg(not(windows))]
    let _ = (window, color);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            execute_batch,
            notify,
            set_window_border
        ])
        .run(tauri::generate_context!())
        .expect("error while running STUDIÉ");
}
