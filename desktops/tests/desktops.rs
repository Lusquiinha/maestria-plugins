use maestria_plugin::testing::FakeHost;
use serde_json::{Value, json};

const SCREENS: &[(&str, i64)] = &[("screens", 1)];

fn host() -> FakeHost {
    let fake = FakeHost::start(desktops::build());
    fake.respond("screen.list", |_| {
        Ok(json!([{"id": null, "title": "sessões", "current": true, "scoped": true, "tabs": []}]))
    });
    fake.respond("sessions.list", |_| Ok(json!([])));
    fake.respond("sessions.focused", |_| {
        Ok(json!({"id": "tab9", "kind": "claude"}))
    });
    fake.respond("screen.create", |p| {
        Ok(json!({"id": format!("maestria.desktops/{}", p["name"].as_str().unwrap())}))
    });
    fake
}

fn methods(fake: &FakeHost) -> Vec<String> {
    fake.requests().into_iter().map(|(m, _)| m).collect()
}

#[tokio::test]
async fn startup_scopes_sessions_and_sets_strip() {
    let fake = host();
    fake.initialize(SCREENS).await.unwrap();
    let configure = fake.wait_for("screen.configure").await;
    assert_eq!(configure, json!({"id": null, "scoped": true}));
    let strip = fake.wait_for("sidebar.strip.set").await;
    assert_eq!(strip["items"][0]["label"], "1");
    assert_eq!(strip["items"][0]["active"], true);
    let sidebar = fake.wait_for("sidebar.update").await;
    assert_eq!(sidebar["blocks"][0]["type"], "list");
}

#[tokio::test]
async fn startup_readopts_existing_desktop_screens() {
    let fake = host();
    fake.respond("screen.list", |_| {
        Ok(json!([
            {"id": null, "title": "sessões", "current": true},
            {"id": "maestria.desktops/4", "title": "desktop 4", "current": false}
        ]))
    });
    fake.initialize(SCREENS).await.unwrap();
    let created = fake.wait_for("screen.create").await;
    assert_eq!(created["name"], "4");
    assert_eq!(created["scoped"], true);
}

#[tokio::test]
async fn old_maestria_logs_and_stays_quiet() {
    let fake = host();
    fake.initialize(&[]).await.unwrap();
    fake.wait_for("window.showBanner").await;
    fake.invoke_command("goto", Some(json!({"n": 3})))
        .await
        .unwrap();
    assert!(fake.logs().iter().any(|l| l.contains("Maestria 3.10")));
    assert!(methods(&fake).iter().all(|m| !m.starts_with("screen.")));
    assert!(methods(&fake).iter().all(|m| !m.starts_with("sidebar.")));
}

#[tokio::test]
async fn keybinding_goto_3_enters_desktop_3() {
    let fake = host();
    fake.initialize(SCREENS).await.unwrap();
    fake.wait_for("sidebar.strip.set").await;
    fake.invoke_command("goto", Some(json!({"n": 3})))
        .await
        .unwrap();
    let requests = fake.requests();
    let created = requests.iter().find(|(m, _)| m == "screen.create").unwrap();
    assert_eq!(created.1["name"], "3");
    let entered = requests.iter().find(|(m, _)| m == "screen.enter").unwrap();
    assert_eq!(entered.1, json!({"id": "maestria.desktops/3"}));
}

#[tokio::test]
async fn strip_click_goes_to_desktop() {
    let fake = host();
    fake.initialize(SCREENS).await.unwrap();
    fake.wait_for("sidebar.strip.set").await;
    fake.view_action("strip", "5", json!({})).await;
    let entered = fake.wait_for("screen.enter").await;
    assert_eq!(entered, json!({"id": "maestria.desktops/5"}));
}

#[tokio::test]
async fn send_moves_the_focused_tab_without_following() {
    let fake = host();
    fake.initialize(SCREENS).await.unwrap();
    fake.wait_for("sidebar.strip.set").await;
    fake.invoke_command("send", Some(json!({"n": 2})))
        .await
        .unwrap();
    let moved = fake.wait_for("tab.moveToScreen").await;
    assert_eq!(
        moved,
        json!({"tabId": "tab9", "screen": "maestria.desktops/2", "follow": false})
    );
    assert!(!methods(&fake).contains(&"screen.enter".to_owned()));
}

#[tokio::test]
async fn sidebar_click_on_a_tab_focuses_it() {
    let fake = host();
    fake.initialize(SCREENS).await.unwrap();
    fake.wait_for("sidebar.strip.set").await;
    fake.view_action("sidebar", "tab:tab7", json!({})).await;
    let focused: Value = fake.wait_for("session.focus").await;
    assert_eq!(focused, json!({"tabId": "tab7"}));
}

#[tokio::test]
async fn leaving_an_empty_desktop_deletes_its_screen() {
    let fake = host();
    fake.respond("screen.list", |_| {
        Ok(json!([
            {"id": null, "current": false},
            {"id": "maestria.desktops/3", "current": true}
        ]))
    });
    fake.initialize(SCREENS).await.unwrap();
    fake.wait_for("sidebar.strip.set").await;
    fake.invoke_command("goto", Some(json!({"n": 1})))
        .await
        .unwrap();
    let deleted = fake.wait_for("screen.delete").await;
    assert_eq!(deleted, json!({"id": "maestria.desktops/3"}));
}

#[tokio::test]
async fn bad_desktop_number_is_an_error() {
    let fake = host();
    fake.initialize(SCREENS).await.unwrap();
    fake.wait_for("sidebar.strip.set").await;
    let out = fake.invoke_command("goto", Some(json!({"n": 12}))).await;
    assert!(out.is_err());
}
