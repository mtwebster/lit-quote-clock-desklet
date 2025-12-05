# Literary Quote Clock Desklet

A Cinnamon desklet that displays literary quotes matching the current time, using data from the [Literature Clock](https://github.com/JohannesNE/literature-clock) project.

## Features

- Displays quotes from literature that reference the current time (HH:MM format)
- Updates automatically every minute
- Randomly selects from multiple quotes when available for a given time
- Customizable font size and colors

## Installation

1. Copy this directory to your Cinnamon desklets folder:
   ```bash
   cp -r lit-quote@mtwebster.org ~/.local/share/cinnamon/desklets/
   ```

2. Restart Cinnamon (Alt+F2, type 'r', press Enter) or log out and back in

3. Right-click on your desktop, select "Add Desklets", and add "Literary Quote Clock"

## Configuration

Right-click the desklet and select "Configure" to adjust:
- Font size
- Quote text color
- Source text color

## Data Source

The desklet downloads quotes from:
https://github.com/JohannesNE/literature-clock/blob/master/litclock_annotated.csv

The CSV file (~1MB) is downloaded on first run and cached locally at:
`~/.cache/lit-quote@mtwebster.org/litclock_annotated.csv`

The cache is refreshed automatically once per week.

## How It Works

- The desklet fetches a CSV file containing thousands of literary quotes
- Data is cached locally and only re-downloaded once per week
- Each quote is associated with a specific time (e.g., "midnight", "3:15 PM")
- When the system clock changes, the desklet finds and displays a matching quote
- If multiple quotes exist for a time, one is randomly selected
