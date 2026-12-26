# RICE: what to work on next

Score = Reach x Impact x Confidence / Effort. **These are Claude's estimates, not user data.** Replace them after talking to real users.

- **Reach:** of 10 likely users (reviewers, product managers, engineers), how many would use it in a normal week.
- **Impact:** 3 very big, 2 big, 1 medium, 0.5 small.
- **Confidence:** 80% if it works and has been tested here, 50% if the main claim is still a guess.
- **Effort:** 1 small to 3 large. For built features this is the work left to make them demo-ready, not the work already done.

| Rank | Feature | Status | Reach | Impact | Confidence | Effort | Score | Decision |
|---|---|---|---|---|---|---|---|---|
| 1 | Call Review | Built | 10 | 3 | 80% | 1 | **24.0** | Keep. Start Here now leads into it. |
| 2 | Start Here and the demo website | New, built | 10 | 2 | 80% | 1 | **16.0** | Put it online once you approve it. |
| 3 | Repeat-back fix | New, built | 5 | 3 | 50% | 1 | **7.5** | Keep. Safety comes first. |
| 4 | Test Lab: Release Check and Pass Rate | Built | 6 | 3 | 80% | 2 | **7.2** | Keep. It is the strongest proof for engineers. |
| 5 | Call Health | New, built | 8 | 2 | 80% | 2 | **6.4** | Try it on one real Bolna call. |
| 6 | Call summary and log | New, built | 8 | 1 | 80% | 1 | **6.4** | Keep. |
| 7 | Call Insights | Built | 8 | 2 | 80% | 2 | **6.4** | Keep. Shorten the page. |
| 8 | Claude connection (MCP) | New, built | 4 | 2 | 80% | 1 | **6.4** | Keep. Useful to teams that already work in Claude. |
| 9 | Fix First | Built | 7 | 3 | 50% | 2 | **5.2** | Keep. Check that a real reviewer trusts the ranking. |
| 10 | Client Rules | New, built | 7 | 3 | 50% | 2 | **5.2** | Keep as a shortlist. Raise its accuracy before trusting a verdict. |
| 11 | Call Import | Built | 6 | 3 | 50% | 2 | **4.5** | Test with a real account. So far only a stand-in was used. |
| 12 | Check the Checker | Built | 3 | 3 | 50% | 1 | **4.5** | Needs three people, not more code. |
| 13 | Noisy Calls | Built | 5 | 2 | 80% | 2 | **4.0** | Keep. It found the skin reaction miss. |
| 14 | CSV report | New, built | 4 | 1 | 80% | 1 | **3.2** | Keep. |
| 15 | Live Call | Built | 8 | 1 | 80% | 2 | **3.2** | Good for a demo. Don't add more to it. |
| 16 | Migration Check | Planned | 6 | 3 | 50% | 3 | **3.0** | Build next. |
| 17 | Search | Planned | 5 | 0.5 | 80% | 1 | **2.0** | Small. Add when there are more calls. |
| 18 | Tone Sense | Built | 4 | 0.5 | 50% | 2 | **0.5** | Freeze. No more work. |

## Where RICE was not followed
The repeat-back fix scored near the bottom before it was built, because few callers have a health or payment problem on a noisy line. It was built first anyway: missing one of those calls can hurt someone. RICE undercounts rare but serious problems. Its score is higher now only because the work left is small.
