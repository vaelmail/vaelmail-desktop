use std::sync::Mutex;
use std::time::{Duration, Instant};

const WINDOW: Duration = Duration::from_secs(60);
const LIMIT: usize = 3;

#[derive(Default)]
pub struct Restarts {
    recent: Mutex<Vec<Instant>>,
}

impl Restarts {
    pub fn allow(&self, now: Instant) -> bool {
        let mut recent = self
            .recent
            .lock()
            .unwrap_or_else(|poison| poison.into_inner());
        recent.retain(|at| now.duration_since(*at) < WINDOW);
        if recent.len() >= LIMIT {
            return false;
        }
        recent.push(now);
        true
    }
}

#[cfg(target_os = "linux")]
pub fn watch(window: &tauri::WebviewWindow) {
    use tauri::Manager;
    use webkit2gtk::WebViewExt;

    use crate::state::AppState;

    let app = window.app_handle().clone();
    let restarts = Restarts::default();
    let attached = window.with_webview(move |webview| {
        webview
            .inner()
            .connect_web_process_terminated(move |view, reason| {
                log::error!("the page process ended: {reason:?}");
                let state = app.state::<AppState>();
                crate::graphics::note_failure(&state.data_dir);
                if restarts.allow(Instant::now()) {
                    state
                        .recovered
                        .store(true, std::sync::atomic::Ordering::Relaxed);
                    view.reload();
                } else {
                    log::error!("the page process keeps ending, giving up");
                }
            });
    });
    if let Err(error) = attached {
        log::warn!("the page process cannot be watched: {error}");
    }
}

#[cfg(not(target_os = "linux"))]
pub fn watch(_window: &tauri::WebviewWindow) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_crash_loop_is_not_reloaded_forever() {
        let restarts = Restarts::default();
        let start = Instant::now();
        assert!((0..LIMIT).all(|_| restarts.allow(start)));
        assert!(!restarts.allow(start));
        assert!(restarts.allow(start + WINDOW));
    }
}
