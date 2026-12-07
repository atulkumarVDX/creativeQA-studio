# Turbo QA Studio — UX prototype test script

**What this is:** a test of a new layout for Turbo QA Studio (D163). The ad preview and the checks are the real 7.23.0 ones; only the layout around them is new. Your feedback decides what goes into the app.

**Time:** about 25 minutes. **You need:** two or three Turbo ZIPs you know well.

## Run it on your machine

1. Get the `prototype/ux-shell` branch of the Turbo QA Studio repository.
2. In the project folder, install once:

   ```bash
   npm install
   ```

3. Start it:

   ```bash
   npm run dev
   ```

4. Open http://localhost:5173/prototype.html in Chrome. (The current app is still at http://localhost:5173/.)

Your ZIPs stay in your browser. Marks you set are saved in this browser only.

## Tasks

Do each task without help first. Think aloud, or note where you hesitated.

| # | Task | What we watch for |
|---|------|-------------------|
| 1 | Open a ZIP. | Do you know what to do on the first screen? |
| 2 | On the Overview, find how many issues must be fixed and how far the review is. | Are the counts and progress easy to find? |
| 3 | Open the teasers, then go back to the main unit. | Can you get to each creative quickly? |
| 4 | In Main Unit, show only the 300x600 size, then compare 970x546 with 300x250. | Are Single view, Compare and the size chips clear? |
| 5 | Go to the second tab of the ad and its second slide. | Is it clear that you use the ad's own tabs and arrows? |
| 6 | Review three issues: use J to move, I for intentional, D for the designer. | Is the progress bar useful? Is the shortcut legend easy to see? |
| 7 | Pick an element on the ad and find its font size. Then open the Component tab on a tab with a gallery or map. | Is the difference between Element and Component clear? Did the right component appear on its own? |
| 8 | (Package with Dotter) Upload a Dotter data token for the gallery from the Component tab, then go back to the package data. | Can you find where to upload? |
| 8b | Collapse the right panel, then open it again. | Is the extra room for the ad useful? Is the way back obvious? |
| 9 | Download the report, then run the layout audit. | Do you find these in the app menu (⋮)? |
| 10 | Open the size matrix, then find all assets and come back. | Do you know how to get back? |
| 11 | Switch to dark theme and repeat task 4. | Does everything stay readable? |
| 12 | Keyboard only: switch to another tab of the ad without the mouse (press Tab until the tab picker appears in the toolbar). | Is every tab and slide reachable? |

## After the tasks

Answer on a 1–5 scale (1 = strongly disagree, 5 = strongly agree):

1. I knew what to do on the first screen.
2. I could reach the main unit and the teasers quickly.
3. The ad had enough room in Main Unit.
4. Reviewing issues was faster than in the current app.
5. The app looked consistent from page to page.
6. I did not miss the tab and slide buttons.

And in your own words:

- What was confusing?
- What would you change first?
- Anything you could do in the current app that you could not find here?

Send your notes with the package names you used (not the ZIPs) and your browser.

## Known limits

- Overview thumbnails: the Main Unit card shows a small live copy of the preview ("Taking snapshot…") for a few seconds until its still is ready. Leaving Overview before then restarts it on the next visit. The Teaser card shows text when the package has no teaser video.
- The Findings and Assets pages still use the current app's style.
- Dotter upload is offered for Dotter galleries and for galleries built on a Dotter template. Location maps and dynamic copy show that upload is not available in the preview yet.
- Clicks on some galleries do not pick the component; the Component tab selects the component on the current tab by itself.
- Fixed in 7.23.1 (D165): after switching from another app back to the browser, the ad no longer disappears.
- CTV/OTT generation needs the local render service that `npm run dev` starts.
