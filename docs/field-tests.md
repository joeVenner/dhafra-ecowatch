# Field tests

Evidence that the core works with real people (Milestone 3, 15 December, pass/fail: "tested
with 2 or more real people"). One section per session. Fill it in on the day; do not tidy
away problems: they are the point.

## How to run a session

**Before**
- [ ] Production deployed and the live link opens on both an iPhone (Safari) and an Android (Chrome).
- [ ] Database migrations applied; responder invite code set in Vercel.
- [ ] Litter site chosen: litter that is **already there** (never place litter to photograph it).
- [ ] Testers briefed in one sentence: "Report the waste you see; I will not help unless you are stuck."
- [ ] Testers agree to take part and to have their screen recorded, not their face.
- [ ] Gloves, bags and a scale (if weighing) for the clean-up.

**During**
- Time each report from opening the link to the "Thank you" screen (target: under 60 s).
- Note every hesitation, wrong tap and question, word for word.
- Do not explain the app unless the tester is stuck for more than 30 s; note when you did.
- At least one complete loop: report → responder claims → clean → after photo → verified.

**After**
- Count reports, spots, verified clean-ups, kg/bags.
- Export the data (`/api/export.csv`) and save it with the session.
- Ask each tester the three questions below.
- Turn every problem into an issue and note the fix.

---

## Session 0: 13 December, solo dry run by the developer (near home, not in Al Dhafra)

**Not the Milestone 3 test:** one person (Yassir) played all three roles on one phone, to check
the live app end to end with the real AI the evening before the session with two testers.
Numbers below are from the live database (reports, AI analyses, clean-ups, audit trail) for
13 December 21:00 to 21:35 UAE time.

**Found first:** the live app had been running in demo mode (fixed sample AI answers), and once
demo mode was turned off the OpenAI key turned out to have expired, so every report showed "The
AI is busy right now". Fixed the same evening: `DEMO_MODE=false`, new key, redeployed. Every AI
answer below is from the real models.

### What happened, step by step (UAE time)

| Time | Role | Step | Result |
|---|---|---|---|
| 21:18 | Camper | First photo | AI analysis in 4.9 s; not confirmed (photo taken again) |
| 21:19 | Camper | Second photo, voice note, confirm | AI in 3.7 s: plastic bag and other waste, small amount, high risk to animals. Voice note transcribed (2.0 s) and translated (2.2 s). Label confirmed unchanged |
| 21:19 | System | Duplicate check | Report joined the open spot already at that place (from an earlier test on 8 December): now 3 reports |
| 21:28 | Dispatcher | Assign page, "Suggest a worker", "Use this worker", Save | Spot assigned to the worker test account |
| 21:28 | Crew | Claim | Spot claimed |
| 21:30 | Crew | After photo with one bag **left on purpose** | AI: **partly cleaned**, medium confidence, box drawn on the bag still visible ("some waste is still visible in the after image at the upper right") |
| 21:30 | Dispatcher | Decision | Agreed with the AI; spot went back to open |
| 21:31 | Crew | Claimed again, cleaned the rest, new after photo | AI: **cleaned**, high confidence ("none of the waste seen before is visible") |
| 21:31 | Dispatcher | Decision | Confirmed: spot cleaned |

### Results

| Measure | Result |
|---|---|
| Reports filed / confirmed | 2 / 1 |
| AI labels accepted unchanged | 1 / 1 |
| Photo analysis time | 3.7 s and 4.9 s |
| Upload to confirmed report (incl. voice note) | 43 s |
| Full loop: report, assign, claim, clean, after photo, verified | Yes, in 12 minutes |
| After-photo check caught the bag left behind | Yes (partly cleaned, then cleaned) |
| Clean-ups verified | 1 (after one partial) |
| Bags / kg entered | 2 bags, 1 kg (entered on both after photos) |
| Errors | "AI is busy" on every report until the expired key was replaced |

### Problems found

| # | What happened | Severity | Fix | Status |
|---|---|---|---|---|
| 1 | Live app was still in demo mode, so no real AI ran in production before today | High | `DEMO_MODE=false` in Vercel, redeployed | Fixed 13 Dec |
| 2 | Expired OpenAI key: every report failed with "The AI is busy right now", which hides the real cause from staff | High | New key, redeployed; check the key before each session | Fixed 13 Dec |
| 3 | A new report at a place tested before joins that old spot, so test numbers mix with earlier tests | Medium | Run the 14 Dec session at a new litter spot | Planned |
| 4 | Bags and kg were entered on both the partial and the final after photo; totals may count the same clean-up twice | Low | Check how totals add up partial clean-ups before the final submission | Open |

---

## Session 1 plan: 14 December, near home (not in Al Dhafra)

Status: **planned, not yet run.** Results below are filled in only from the session itself and
from the live database (counts of reports, spots, clean-ups and labels created that day).

**Roles (three people, on the live link, each on their own phone):**

| Role | Who | Account | Goal |
|---|---|---|---|
| Camper (reporter) | Friend 1 | none: opens the public link | Report 2–3 pieces of litter that are already there |
| Crew (worker) | Friend 2 | shared worker test login | Claim, clean, after photo |
| Dispatcher (worker admin / admin) | Yassir | worker admin test login | Assign the spot, confirm the clean-up, watch the data |

### Scenario A: the camper reports (target: each report under 60 s)
1. Open the live link from a WhatsApp message (as a visitor would), tap "Report waste".
2. Take a live photo of litter that is already there; faces are blurred on the phone first.
3. Check the AI's waste type, amount and risk to animals; correct anything wrong; confirm.
4. Second report: add a voice note in Arabic (or their own language) describing the spot.
5. Third report (optional): litter close to the first, to see whether it merges into the same spot.

Observe: time from opening the link to "Thank you", every hesitation and question, whether the
AI label was accepted unchanged or corrected.

### Scenario B: the dispatcher assigns
1. Sign in as worker admin, open Assign; the new spot is in "Spots to assign".
2. Read "Team right now", press "Suggest a worker", check the reason, press "Use this worker", Save.
3. Check the public map shows the spot (rounded location, no exact camp).

Observe: whether the suggestion made sense and how long assigning took.

### Scenario C: the crew cleans
1. Sign in as worker, open "My work"; the assigned spot is at the top; use "Plan my run".
2. Claim the spot, walk to it, pick up the litter (gloves, bags), count the bags.
3. Take the after photo at the spot and send it.
4. The AI compares before and after; the dispatcher confirms; the spot shows as cleaned.

Observe: whether the after photo check agreed with what people saw, and bags or kg removed.

### Scenario D: the data afterwards
1. Dispatcher opens Hotspots and asks "Ask the data" one question about the session.
2. Download `/api/export.csv` and save it with the session evidence.

**Pass for Milestone 3:** at least two real people used the live app and at least one full loop
(report, assign, claim, clean, after photo, verified) completed.

---

## Session 1 results: 14 December, [place]

**People:** [n] reporters, [n] responders. [Roles only: no names unless they agree.]
**Phones:** [e.g. iPhone 13 / iOS 18 Safari; Samsung A54 / Chrome]
**Conditions:** [time of day, light, wind, mobile signal]

### Results

| Measure | Result |
|---|---|
| Reports filed | |
| Median time to report (s) | |
| Reports under 60 s | /  |
| AI labels accepted unchanged | /  |
| Spots created / merged | |
| Clean-ups verified | |
| kg removed / bags filled | |
| Face blur failures (nothing uploaded) | |
| Errors seen | |

### Report timings

| Tester | Phone | Language | Time (s) | Helped? | Notes |
|---|---|---|---|---|---|
| R1 | | | | | |
| R2 | | | | | |

### Problems found

| # | What happened | Who / phone | Severity | Fix | Status |
|---|---|---|---|---|---|
| 1 | | | | | |

### Tester feedback

1. What was hardest?
2. Would you use this at a desert camp? Why or why not?
3. What would you change first?

| Tester | Answers (their words) |
|---|---|
| R1 | |

### Evidence

- Screen recordings: [file names; faces not shown]
- Before/after photos of the clean-up: [file names]
- Export: [file name]
