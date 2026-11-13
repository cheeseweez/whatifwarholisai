# Build plan v1
*2026-11-13. Decisions from Shinyoung's answers: vector drawing, studio riso inks with density %, 2+ options emailed at 6am, every day goes live, private repo, ronanora.com first.*

## The daily loop

| Time (Pacific) | What happens | Who |
|---|---|---|
| 05:00 | Scout reads the last 24 hours of #mukbang on YouTube for Global, US and Korea | Agent |
| 05:15 | Agent ranks foods three ways, picks 2–3 candidates, draws each as a can, separates inks | Agent |
| 06:00 | Email with the options: food, rankings, preview, ink recipe | Agent → Shinyoung |
| By 10:00 | Shinyoung taps one option in the email. It goes live as "Day N, proof" | Shinyoung |
| 10:00 fallback | If nothing is picked, option 1 goes live, so no day is ever skipped | Agent |
| Same day | Print at the studio, photo replaces the proof on the site | Shinyoung |

The print is stamped with its exact window, for example "What the internet ate, Nov 13 05:00 → Nov 14 05:00 PT," plus the view count at capture time.

## Steps

### Step 0. Accounts and keys (Shinyoung, about 1 hour)
1. Create a private GitHub repo named `what-if-warhol-is-an-ai` on github.com and give Claude the URL to connect this folder to it.
2. Google Cloud: create a project, enable YouTube Data API v3, create an API key. The free quota is enough.
3. Anthropic API key for the agent.
4. Resend account for the 6am email (free tier is enough).
5. Netlify: a new site for this project, separate from the portfolio site.

### Step 1. Ink system (Claude)
- Palette from the studio chart: 13 inks, density in percent.
- Screen simulator that overprints layers with multiply blending, so a preview shows roughly what two inks make on paper.
- First real test: print a swatch sheet of overprint pairs at the studio, photograph it, correct the simulator.

### Step 2. The can template (Claude, Shinyoung approves)
- One fixed can in vector: lid, upper band, lower band, name banner, medallion, food slot.
- Warhol-like, not a copy of the Campbell's label. Original lettering and medallion.
- Every shape is tagged with an ink and a density, for example "upper band: Red 100%".
- Default colorway: Red 100%, Black 100%, Yellow 60% (gold). 2–4 inks per print.

### Step 3. Trend scout (Claude)
- For each region (Global, US, Korea): YouTube search for #mukbang uploaded in the last 24 hours, then fetch view counts.
- Claude reads every title in English and Korean and names the food, for example 불닭볶음면 → Buldak.
- Three rankings per region:
  - **Views:** total views of videos about that food.
  - **Hashtag use:** number of videos that day tagging that food. YouTube does not publish hashtag counts, so this counts videos found, which is an estimate.
  - **Title mentions:** how many titles name the food.
- Output: up to 9 short lists, saved with the raw numbers.

### Step 4. Drawing agent (Claude)
- For each candidate, Claude draws the food as flat vector shapes inside the can's food slot, using only the day's inks.
- Repeat rule: if the food appeared on any earlier day, reuse that drawing and pick a colorway never used before. The history file tracks every colorway.
- Check before sending: the shapes stay inside the slot, use at most 4 inks, and leave no ink area thinner than the riso can hold.

### Step 5. Separation and files (Claude)
For each option:
- One grayscale file per ink, where gray darkness = density, which is the format riso studios take.
- A layered PSD with one layer per ink.
- An ink recipe card: ink order, density for each part, paper, size.
- A screen preview from the simulator.

### Step 6. The 6am email (Claude)
- Runs on GitHub Actions on a schedule.
- Each option shows the food, its rank in each of the 9 lists, the preview and the recipe.
- One button per option. Tapping it records the pick and publishes the day.

### Step 7. Website (Claude, Shinyoung approves design)
- Address: a subdomain such as `daily.ronanora.com`. Later it moves to its own domain with a redirect, and nothing breaks.
- Home: today's can, big, with the window and numbers.
- Day page: the numbers, every candidate the agent proposed, the pick, the ink recipe, the files, the print photo.
- Series page: 32 cans in a row, like the 1962 Ferus Gallery shelf.
- Shop buttons stay hidden until selling starts.

### Step 8. Dry run (both, 7 days)
- Run the full loop privately for a week before Day 1. Fix the drawings, the email and the timing.
- Print at least 2 of the dry-run days to test the recipes on paper.

### Step 9. Day 1
- Launch date to be decided.

### Step 10. Shop (later, when the site has traction)
- See "Selling" below.

## Keeping the print fresh
The feed moves on before the ink dries. You cannot win that race, so the print should not try. It should freeze the moment instead:
1. **Stamp the window.** Each print states its exact 24-hour window and the view count at capture. The print becomes a dated receipt, not a late headline.
2. **Make it same-day.** The agent prepares everything by 06:00. If you pick by 07:00 and print when the studio opens, the print is made within hours of its window.
3. **Let the lag be part of the joke.** "By the time this was printed, the internet had already eaten something else" is the piece's argument about permanence.

## Selling
Needs: payments, shipping rates, sales tax, inventory.

**Recommendation: Shopify, connected to this site with the Buy Button.** It does all four in one place, prints shipping labels, and tracks how many copies of each day are left. The site keeps its own design, and nothing about the art pages changes.

The alternative is Stripe, which your current shop already uses through a Payment Link. Stripe can handle payment and tax, but shipping rates and inventory would have to be built by hand. That is fine for a few prints, and too much work for a new edition every day.

Nothing needs to be decided until selling starts. The site stores each day as its own product record from Day 1, so connecting a store later is a small step.

## Open questions
- How many copies per day? One sold plus one archive copy, or a small edition?
- Can you reach the studio every day? What are its hours? If not, batching every few days still works because each print carries its own window.
- Print size and paper.
- Is 10:00 the right fallback time?
