use tauri::State;
use vael_client::realtime::{Status, Subscription};

use crate::state::AppState;

#[tauri::command]
pub fn realtime_subscribe(state: State<'_, AppState>, queries: Vec<Subscription>) {
    if let Some(realtime) = state.realtime() {
        realtime.subscribe(queries);
    }
}

#[tauri::command]
pub fn realtime_reconnect(state: State<'_, AppState>) {
    if let Some(realtime) = state.realtime() {
        realtime.reconnect();
    }
}

#[tauri::command]
pub fn realtime_status(state: State<'_, AppState>) -> Status {
    *state.status.lock().unwrap()
}
