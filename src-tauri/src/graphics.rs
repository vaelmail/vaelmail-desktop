use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use vael_store::GraphicsMode;

const FILE: &str = "render-state.json";

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct RenderState {
    version: String,
    running: bool,
    pid: u32,
    failures: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Environment {
    pub nvidia: bool,
    pub wayland: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Plan {
    Untouched,
    NoExplicitSync,
    Compatible,
}

fn path(directory: &Path) -> PathBuf {
    directory.join(FILE)
}

fn load(directory: &Path) -> RenderState {
    std::fs::read(path(directory))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn store(directory: &Path, state: &RenderState) {
    let _ = std::fs::create_dir_all(directory);
    if let Ok(bytes) = serde_json::to_vec(state) {
        let _ = std::fs::write(path(directory), bytes);
    }
}

fn alive(pid: u32) -> bool {
    let read = |id: &str| std::fs::read_to_string(format!("/proc/{id}/comm")).ok();
    pid != 0 && pid != std::process::id() && {
        let other = read(&pid.to_string());
        other.is_some() && other == read("self")
    }
}

pub fn begin(directory: &Path, version: &str) -> u32 {
    let previous = load(directory);
    if previous.running && alive(previous.pid) {
        return previous.failures;
    }
    let failures = match (previous.version == version, previous.running) {
        (false, _) => 0,
        (true, true) => previous.failures + 1,
        (true, false) => previous.failures,
    };
    store(
        directory,
        &RenderState {
            version: version.to_owned(),
            running: true,
            pid: std::process::id(),
            failures,
        },
    );
    failures
}

pub fn note_failure(directory: &Path) {
    let state = load(directory);
    store(
        directory,
        &RenderState {
            failures: state.failures + 1,
            ..state
        },
    );
}

pub fn finish(directory: &Path) {
    let state = load(directory);
    if state.pid != std::process::id() {
        return;
    }
    store(
        directory,
        &RenderState {
            running: false,
            ..state
        },
    );
}

pub fn forgive(directory: &Path) {
    let state = load(directory);
    store(
        directory,
        &RenderState {
            failures: 0,
            ..state
        },
    );
}

pub fn plan(mode: GraphicsMode, failures: u32, environment: Environment) -> Plan {
    match mode {
        GraphicsMode::Full => Plan::Untouched,
        GraphicsMode::Compatible => Plan::Compatible,
        GraphicsMode::Auto if failures > 0 => Plan::Compatible,
        GraphicsMode::Auto if environment.nvidia && !environment.wayland => Plan::Compatible,
        GraphicsMode::Auto if environment.nvidia => Plan::NoExplicitSync,
        GraphicsMode::Auto => Plan::Untouched,
    }
}

#[cfg(target_os = "linux")]
fn folder(variable: &str, fallback: &str, identifier: &str) -> Option<PathBuf> {
    std::env::var_os(variable)
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(fallback)))
        .map(|base| base.join(identifier))
}

#[cfg(target_os = "linux")]
pub fn prepare(identifier: &str, version: &str) -> Plan {
    let (data, config) = match crate::portable::root() {
        Some(root) => (Some(root.join("data")), Some(root.join("config"))),
        None => (
            folder("XDG_DATA_HOME", ".local/share", identifier),
            folder("XDG_CONFIG_HOME", ".config", identifier),
        ),
    };
    let mode = config.map_or(GraphicsMode::Auto, |config| {
        vael_store::SettingsFile::new(&config).load().graphics
    });
    let failures = data.map_or(0, |data| begin(&data, version));
    apply(mode, failures)
}

#[cfg(not(target_os = "linux"))]
pub fn prepare(_identifier: &str, _version: &str) -> Plan {
    Plan::Untouched
}

#[cfg(target_os = "linux")]
fn environment() -> Environment {
    Environment {
        nvidia: Path::new("/proc/driver/nvidia/version").exists()
            || Path::new("/sys/module/nvidia").exists(),
        wayland: std::env::var_os("WAYLAND_DISPLAY").is_some()
            && std::env::var("GDK_BACKEND").map_or(true, |backend| !backend.starts_with("x11")),
    }
}

#[cfg(target_os = "linux")]
fn suggest(name: &str, value: &str) {
    if std::env::var_os(name).is_none() {
        std::env::set_var(name, value);
    }
}

#[cfg(target_os = "linux")]
fn apply(mode: GraphicsMode, failures: u32) -> Plan {
    let plan = plan(mode, failures, environment());
    match plan {
        Plan::Untouched => {}
        Plan::NoExplicitSync => suggest("__NV_DISABLE_EXPLICIT_SYNC", "1"),
        Plan::Compatible => {
            suggest("__NV_DISABLE_EXPLICIT_SYNC", "1");
            suggest("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        }
    }
    plan
}

#[cfg(test)]
mod tests {
    use super::*;

    const PLAIN: Environment = Environment {
        nvidia: false,
        wayland: true,
    };

    fn directory() -> PathBuf {
        std::env::temp_dir().join(format!("vael-render-{}", uuid::Uuid::new_v4()))
    }

    #[test]
    fn a_healthy_machine_keeps_the_fast_path() {
        assert_eq!(plan(GraphicsMode::Auto, 0, PLAIN), Plan::Untouched);
    }

    #[test]
    fn a_crash_switches_to_compatible_graphics_unless_overruled() {
        assert_eq!(plan(GraphicsMode::Auto, 1, PLAIN), Plan::Compatible);
        assert_eq!(plan(GraphicsMode::Full, 3, PLAIN), Plan::Untouched);
        assert_eq!(plan(GraphicsMode::Compatible, 0, PLAIN), Plan::Compatible);
    }

    #[test]
    fn nvidia_gets_the_smallest_workaround_that_helps() {
        let nvidia = |wayland| Environment {
            nvidia: true,
            wayland,
        };
        assert_eq!(
            plan(GraphicsMode::Auto, 0, nvidia(true)),
            Plan::NoExplicitSync
        );
        assert_eq!(plan(GraphicsMode::Auto, 0, nvidia(false)), Plan::Compatible);
    }

    #[test]
    fn only_unclean_exits_of_the_same_version_count() {
        let dir = directory();
        assert_eq!(begin(&dir, "1"), 0);
        finish(&dir);
        assert_eq!(begin(&dir, "1"), 0);
        assert_eq!(begin(&dir, "1"), 1);
        finish(&dir);
        assert_eq!(begin(&dir, "1"), 1);
        assert_eq!(begin(&dir, "2"), 0);
        note_failure(&dir);
        finish(&dir);
        assert_eq!(begin(&dir, "2"), 1);
        forgive(&dir);
        finish(&dir);
        assert_eq!(begin(&dir, "2"), 0);
        let _ = std::fs::remove_dir_all(dir);
    }
}
