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
