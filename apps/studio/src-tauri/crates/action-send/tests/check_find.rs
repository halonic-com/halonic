//! Requirement `studio.src-tauri.crates.action-send.action-send`.
//!
//! A check's `find` picks the item of a list answer the kept fields come
//! from, on the same cases as the TypeScript `findListItem` and
//! `assertCheckFind` (Liam's condition 3 on HAL-22378), and the route list
//! refuses a `find` it can't check and a name shared by a placeholder and a
//! text body field (HAL-21212).

mod support;

use halonic_action_send::find::{find_item, parse_find};
use halonic_action_send::{Answer, RouteList, SendResult};
use serde_json::{Map, Value, json};
use support::{ACME_ROUTES, FakeDialogs, FakeKeychain, FakeLog, FakeNetwork, routes, send_with};

const CASES: &str = include_str!(
    "../../../../../../packages/core/action-steppers/src/golden/check-find-cases.json"
);

fn cases(group: &str) -> Vec<Value> {
    let cases: Value = serde_json::from_str(CASES).expect("the shared cases are JSON");
    cases[group].as_array().cloned().expect("a list of cases")
}

#[test]
fn find_item_keeps_from_the_item_the_shared_cases_name() {
    let matches = cases("matches");
    assert!(!matches.is_empty());
    for case in matches {
        let name = case["case"].as_str().unwrap_or_default();
        let find = parse_find(&case["find"]).unwrap_or_else(|error| panic!("{name}: {error}"));
        let found = find_item(&case["answer"], &find);
        let expected = case["item"]
            .as_u64()
            .and_then(|index| case["answer"].get(usize::try_from(index).ok()?))
            .and_then(Value::as_object);
        assert_eq!(found, expected, "{name}");
    }
}

#[test]
fn parse_find_refuses_the_shared_cases() {
    let refused = cases("refused");
    assert!(!refused.is_empty());
    for case in refused {
        let name = case["case"].as_str().unwrap_or_default();
        assert!(parse_find(&case["find"]).is_err(), "{name}");
    }
}

/// The acme list's `GET` route, `acme.read-run`.
const READ_RUN: usize = 1;
/// The acme list's `PATCH` route with a text body field, `acme.set-variable` step 2.
const SET_VARIABLE: usize = 2;
/// The acme list's guided route.
const GUIDED: usize = 7;

fn with_route(index: usize, change: impl FnOnce(&mut Value)) -> Result<RouteList, String> {
    let mut list: Value = serde_json::from_str(ACME_ROUTES).expect("json");
    change(&mut list["routes"][index]);
    RouteList::parse(&list.to_string())
}

#[test]
fn the_route_list_takes_a_find_only_on_a_get_and_only_one_it_can_check() {
    let main = json!({ "name": "main", "target": "branch" });
    assert!(with_route(READ_RUN, |route| route["find"] = main.clone()).is_ok());
    let refused = [
        with_route(SET_VARIABLE, |route| route["find"] = main.clone()),
        with_route(GUIDED, |route| route["find"] = main.clone()),
        with_route(READ_RUN, |route| {
            route["find"] = json!({ "conditions.ref_name": "main" })
        }),
        with_route(READ_RUN, |route| {
            route["find"] = json!({ "name": "{repo}" })
        }),
        with_route(READ_RUN, |route| route["find"] = json!({})),
    ];
    for (index, list) in refused.iter().enumerate() {
        assert!(list.is_err(), "case {index}");
    }
}

#[test]
fn a_placeholder_named_like_a_text_body_field_is_refused() {
    // Liam's review of #6974 (HAL-21212): the page sends the two values apart.
    let shared =
        with_route(
            SET_VARIABLE,
            |route| {
                route["body"][0] =
                    json!({ "name": "name", "kind": "string", "pattern": "^[A-Z]{1,9}$" })
            },
        );
    assert_eq!(
        shared.err().as_deref(),
        Some("acme.set-variable@1 step 2: `name` is both a placeholder and a text body field")
    );
    let constant = with_route(SET_VARIABLE, |route| {
        route["body"][1] = json!({ "name": "name", "kind": "constant", "value": "all" })
    });
    assert!(constant.is_ok());
}

fn send_rulesets(rulesets: Value) -> SendResult {
    let list = with_route(READ_RUN, |route| {
        route["find"] = json!({ "name": "main", "target": "branch" });
        route["keep"] = json!(["id", "enforcement"]);
    })
    .expect("the list loads");
    let network = FakeNetwork::answering(Ok(Answer {
        status: 200,
        content_type: Some("application/json".to_owned()),
        body: rulesets.to_string().into_bytes(),
        ..Answer::default()
    }));
    let request = json!({
        "definition": "acme.read-run", "version": 1, "step": 1,
        "placeholders": { "owner": "acme", "repo": "app", "runId": "1" }
    });
    send_with(
        &list,
        &network,
        &FakeKeychain::signed_in(),
        &FakeDialogs::answering(true),
        &FakeLog::default(),
        request,
    )
}

fn kept(fields: Value) -> Map<String, Value> {
    fields.as_object().cloned().unwrap_or_default()
}

#[test]
fn a_find_route_keeps_from_the_matching_item_of_the_list() {
    let rulesets = json!([
        { "id": 1, "name": "main", "target": "tag", "enforcement": "active" },
        { "id": 2, "name": "main", "target": "branch", "enforcement": "evaluate" },
    ]);
    assert_eq!(
        send_rulesets(rulesets),
        SendResult::Answered {
            status: 200,
            kept: kept(json!({ "id": 2, "enforcement": "evaluate" })),
            error: None,
            unusable: None,
        }
    );
}

#[test]
fn a_find_route_keeps_nothing_when_no_item_matches() {
    for rulesets in [
        json!([{ "id": 1, "name": "release", "target": "branch" }]),
        json!([]),
    ] {
        assert_eq!(
            send_rulesets(rulesets),
            SendResult::Answered {
                status: 200,
                kept: Map::new(),
                error: None,
                unusable: None,
            }
        );
    }
    // The acme list without a find still loads, so the other tests' routes are unchanged.
    assert_eq!(routes().calls.len(), 7);
}
