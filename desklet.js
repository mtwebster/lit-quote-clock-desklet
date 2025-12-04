const St = imports.gi.St;
const Gio = imports.gi.Gio;
const GLib = imports.gi.GLib;
const CinnamonDesktop = imports.gi.CinnamonDesktop;

const Desklet = imports.ui.desklet;
const Settings = imports.ui.settings;

const CSV_URL = "https://raw.githubusercontent.com/JohannesNE/literature-clock/master/litclock_annotated.csv";

class LiteraryQuoteDesklet extends Desklet.Desklet {
    constructor(metadata, desklet_id) {
        super(metadata, desklet_id);

        this.metadata = metadata;
        this.quotes = {};
        this.currentTime = "";

        // Create UI elements
        this._quoteLabel = new St.Label({
            style_class: "litquote-quote-label"
        });
        this._sourceLabel = new St.Label({
            style_class: "litquote-source-label"
        });

        let box = new St.BoxLayout({
            vertical: true,
            style_class: "litquote-container"
        });
        box.add(this._quoteLabel);
        box.add(this._sourceLabel);

        this.setContent(box);
        this.setHeader(_("Literary Clock"));

        // Set up clock
        this.clock = new CinnamonDesktop.WallClock();
        this.clock_notify_id = 0;

        // Set up settings
        this.settings = new Settings.DeskletSettings(this, this.metadata["uuid"], desklet_id);
        this.settings.bind("font-size", "fontSize", this._onSettingsChanged.bind(this));
        this.settings.bind("quote-color", "quoteColor", this._onSettingsChanged.bind(this));
        this.settings.bind("source-color", "sourceColor", this._onSettingsChanged.bind(this));

        // Download quotes
        this._downloadQuotes();
    }

    _downloadQuotes() {
        try {
            let file = Gio.File.new_for_uri(CSV_URL);

            file.load_contents_async(null, (source, result) => {
                try {
                    let [success, contents] = source.load_contents_finish(result);

                    if (success) {
                        // Convert bytes to string
                        let data = contents instanceof Uint8Array
                            ? new TextDecoder().decode(contents)
                            : contents.toString();

                        this._parseCSV(data);
                        this._updateQuote();
                    } else {
                        global.logError("Literary Quote Desklet: Failed to download quotes");
                        this._showError("Failed to download quotes");
                    }
                } catch (e) {
                    global.logError("Literary Quote Desklet: Error processing quotes: " + e);
                    this._showError("Error loading quotes");
                }
            });
        } catch (e) {
            global.logError("Literary Quote Desklet: Error downloading quotes: " + e);
            this._showError("Error loading quotes");
        }
    }

    _parseCSV(data) {
        let lines = data.split('\n');

        // Skip header line
        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;

            // Parse pipe-delimited format
            let parts = lines[i].split('|');
            if (parts.length < 4) continue;

            let time = parts[0].trim();
            let quote = parts[2].trim();
            let source = parts[3].trim();

            // Store quotes by time (HH:MM format)
            if (!this.quotes[time]) {
                this.quotes[time] = [];
            }

            this.quotes[time].push({
                quote: quote,
                source: source
            });
        }

        global.log("Literary Quote Desklet: Loaded " + Object.keys(this.quotes).length + " unique times");
    }

    _showError(message) {
        this._quoteLabel.set_text(message);
        this._sourceLabel.set_text("");
    }

    _clockNotify() {
        this._updateQuote();
    }

    _onSettingsChanged() {
        let quoteStyle = "font-size: " + this.fontSize + "pt; color: " + this.quoteColor + "; padding-bottom: 10px;";
        let sourceStyle = "font-size: " + Math.floor(this.fontSize * 0.8) + "pt; color: " + this.sourceColor + "; font-style: italic;";

        this._quoteLabel.style = quoteStyle;
        this._sourceLabel.style = sourceStyle;

        this._updateQuote();
    }

    on_desklet_added_to_desktop() {
        this._onSettingsChanged();

        if (this.clock_notify_id == 0) {
            this.clock_notify_id = this.clock.connect("notify::clock", () => this._clockNotify());
        }
    }

    on_desklet_removed() {
        if (this.clock_notify_id > 0) {
            this.clock.disconnect(this.clock_notify_id);
            this.clock_notify_id = 0;
        }
    }

    _updateQuote() {
        // Get current time in HH:MM format
        let now = GLib.DateTime.new_now_local();
        let timeStr = now.format("%H:%M");

        // Don't update if time hasn't changed
        if (timeStr === this.currentTime && this._quoteLabel.get_text() !== "") {
            return;
        }

        this.currentTime = timeStr;

        // Get quotes for current time
        let quotesForTime = this.quotes[timeStr];

        if (quotesForTime && quotesForTime.length > 0) {
            // Pick a random quote if multiple exist
            let randomIndex = Math.floor(Math.random() * quotesForTime.length);
            let quoteData = quotesForTime[randomIndex];

            // Clean up the quote text (remove leading/trailing quotes if present)
            let quoteText = quoteData.quote.replace(/^["']|["']$/g, '');

            this._quoteLabel.set_text(quoteText);
            this._sourceLabel.set_text("— " + quoteData.source);
        } else {
            this._quoteLabel.set_text("No quote found for " + timeStr);
            this._sourceLabel.set_text("");
        }
    }
}

function main(metadata, desklet_id) {
    return new LiteraryQuoteDesklet(metadata, desklet_id);
}
