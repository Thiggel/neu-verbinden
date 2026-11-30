//! Public usage figures: how many accounts, published drafts, votes and
//! comments the site holds, overall and per city, and how that has grown.
//!
//! Only counts leave this module. No name, handle, address or single entry is
//! part of the answer, so the figures can be shown to anyone, and they are
//! cached for a few minutes because nobody needs them to the second.

use crate::error::ApiResult;
use crate::state::AppState;
use axum::extract::State;
use axum::Json;
use serde::{Deserialize, Serialize};
use sqlx::Row;

const CACHE_KEY: &str = "stats";
const CACHE_SECONDS: i64 = 300;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CityCount {
    city: String,
    published: i64,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Week {
    /// Monday of the week, as `YYYY-MM-DD`.
    week: String,
    accounts: i64,
    published: i64,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    accounts: i64,
    accounts_30d: i64,
    published: i64,
    published_30d: i64,
    votes: i64,
    comments: i64,
    forks: i64,
    by_city: Vec<CityCount>,
    weeks: Vec<Week>,
    generated_at: String,
}

pub async fn stats(State(state): State<AppState>) -> ApiResult<Json<Stats>> {
    if let Some(hit) = state.cache.get(CACHE_KEY) {
        return Ok(Json(serde_json::from_str(&hit)?));
    }

    // "Published" means what anyone can see in the list: public and not hidden
    // by moderation, which is also what the per-city and weekly figures count.
    let totals = sqlx::query(
        "SELECT
            (SELECT count(*) FROM users) AS accounts,
            (SELECT count(*) FROM users WHERE created_at > now() - interval '30 days') AS accounts_30d,
            (SELECT count(*) FROM scenarios WHERE visibility = 'public' AND hidden_at IS NULL) AS published,
            (SELECT count(*) FROM scenarios WHERE visibility = 'public' AND hidden_at IS NULL
                AND published_at > now() - interval '30 days') AS published_30d,
            (SELECT count(*) FROM votes) AS votes,
            (SELECT count(*) FROM comments WHERE hidden_at IS NULL) AS comments,
            (SELECT count(*) FROM scenarios WHERE parent_id IS NOT NULL) AS forks,
            to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS generated_at",
    )
    .fetch_one(&state.db)
    .await?;

    let by_city = sqlx::query(
        "SELECT city, count(*) AS n FROM scenarios
         WHERE visibility = 'public' AND hidden_at IS NULL
         GROUP BY city ORDER BY n DESC, city",
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|r| CityCount { city: r.get("city"), published: r.get("n") })
    .collect();

    // Twelve weeks including the current one, with empty weeks as zeros so a
    // chart of them does not silently skip quiet stretches.
    let weeks = sqlx::query(
        "WITH w AS (
            SELECT generate_series(
                date_trunc('week', now()) - interval '11 weeks',
                date_trunc('week', now()),
                interval '1 week') AS start
         )
         SELECT to_char(w.start, 'YYYY-MM-DD') AS week,
            (SELECT count(*) FROM users u
               WHERE u.created_at >= w.start AND u.created_at < w.start + interval '1 week') AS accounts,
            (SELECT count(*) FROM scenarios s
               WHERE s.visibility = 'public' AND s.hidden_at IS NULL
                 AND s.published_at >= w.start AND s.published_at < w.start + interval '1 week') AS published
         FROM w ORDER BY w.start",
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|r| Week { week: r.get("week"), accounts: r.get("accounts"), published: r.get("published") })
    .collect();

    let out = Stats {
        accounts: totals.get("accounts"),
        accounts_30d: totals.get("accounts_30d"),
        published: totals.get("published"),
        published_30d: totals.get("published_30d"),
        votes: totals.get("votes"),
        comments: totals.get("comments"),
        forks: totals.get("forks"),
        by_city,
        weeks,
        generated_at: totals.get("generated_at"),
    };
    state.cache.put(CACHE_KEY, serde_json::to_string(&out)?, CACHE_SECONDS);
    Ok(Json(out))
}
