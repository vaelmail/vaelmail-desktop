use tauri::AppHandle;
use vael_client::ClientError;

#[cfg(target_os = "linux")]
#[tauri::command]
pub async fn clipboard_write(app: AppHandle, text: String) -> Result<bool, ClientError> {
    let (sender, receiver) = tokio::sync::oneshot::channel();
    app.run_on_main_thread(move || {
        let clipboard = gtk::gdk::Display::default()
            .filter(|display| display.default_seat().is_some())
            .and_then(|display| gtk::Clipboard::default(&display));
        if let Some(clipboard) = &clipboard {
            clipboard.set_text(&text);
        }
        let _ = sender.send(clipboard.is_some());
    })
    .map_err(|_| ClientError::invalid("the clipboard is not available"))?;
    Ok(receiver.await.unwrap_or(false))
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
pub async fn clipboard_write(_app: AppHandle, _text: String) -> Result<bool, ClientError> {
    Ok(false)
}
