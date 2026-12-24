const PRODUCTION: &str = "https://vaelmail.com";
const REALTIME_PATH: &str = "/api/webmail/realtime";
pub const SESSION_COOKIE: &str = "__Host-vael-session";
pub const LOGIN_COOKIE: &str = "__Host-vael-login";
pub const GENERATION_HEADER: &str = "x-vael-generation";
pub const OPERATION_HEADER: &str = "x-vael-operation";
pub const SOCKET_BODY_LIMIT: usize = 240_000;
pub const SOCKET_FRAME_LIMIT: usize = 8 * 1024 * 1024;
pub const RPC_TIMEOUT_SECS: u64 = 35;
pub const HEARTBEAT_WATCHDOG_SECS: u64 = 60;

pub fn user_agent(version: &str) -> String {
    let platform = if cfg!(target_os = "windows") {
        "Windows NT 10.0; Win64; x64"
    } else if cfg!(target_os = "macos") {
        "Macintosh; Mac OS X 15_0"
    } else {
        "X11; Linux x86_64"
    };
    format!("VaelMail-Desktop/{version} ({platform})")
}

#[cfg(not(feature = "dev-origin"))]
pub fn origin() -> &'static str {
    PRODUCTION
}

#[cfg(feature = "dev-origin")]
pub fn origin() -> &'static str {
    static OVERRIDE: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    OVERRIDE.get_or_init(|| {
        std::env::var("VAEL_DEV_ORIGIN")
            .ok()
            .filter(|value| {
                value.starts_with("http://127.0.0.1:") || value.starts_with("http://localhost:")
            })
            .unwrap_or_else(|| PRODUCTION.to_owned())
    })
}

pub fn realtime_url() -> String {
    format!("{}{REALTIME_PATH}", origin().replacen("http", "ws", 1))
}

pub fn endpoint() -> (String, u16) {
    let parsed = url::Url::parse(origin()).ok();
    let host = parsed.as_ref().and_then(url::Url::host_str);
    let port = parsed.as_ref().and_then(url::Url::port_or_known_default);
    (
        host.unwrap_or("vaelmail.com").to_owned(),
        port.unwrap_or(443),
    )
}

#[cfg(all(test, not(feature = "dev-origin")))]
mod tests {
    use super::*;

    #[test]
    fn production_builds_only_talk_to_vaelmail() {
        std::env::set_var("VAEL_DEV_ORIGIN", "http://127.0.0.1:1");
        assert_eq!(origin(), "https://vaelmail.com");
        assert_eq!(realtime_url(), "wss://vaelmail.com/api/webmail/realtime");
        assert_eq!(endpoint(), ("vaelmail.com".to_owned(), 443));
    }
}
