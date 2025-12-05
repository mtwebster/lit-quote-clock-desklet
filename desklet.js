const St = imports.gi.St;
const Gio = imports.gi.Gio;
const GLib = imports.gi.GLib;
const CinnamonDesktop = imports.gi.CinnamonDesktop;

const Desklet = imports.ui.desklet;
const Settings = imports.ui.settings;

const CSV_URL = "https://raw.githubusercontent.com/JohannesNE/literature-clock/master/litclock_annotated.csv";
const CACHE_FILENAME = "litclock_annotated.csv";
const CACHE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 1 week

class LiteraryQuoteDesklet extends Desklet.Desklet {
    constructor(metadata, desklet_id) {
        super(metadata, desklet_id);

        this.metadata = metadata;
        this.quotes = {};
        this.currentTime = "";

        // Set up cache directory
        let cacheDir = GLib.build_filenamev([GLib.get_user_cache_dir(), metadata.uuid]);
        this.cacheDir = Gio.File.new_for_path(cacheDir);
        this.cacheFile = this.cacheDir.get_child(CACHE_FILENAME);

        // Create UI elements
        this._quoteLabel = new St.Label({
            style_class: "litquote-quote-label"
        });
        this._quoteLabel.clutter_text.set_line_wrap(true);
        this._sourceLabel = new St.Label({
            style_class: "litquote-source-label"
        });

        let box = new St.BoxLayout({
            vertical: true,
            style_class: "litquote-container",
            width: 400, // TODO ??
            natural_height: 400
        });
        box.add(this._quoteLabel);
        box.add(this._sourceLabel);

        this.setContent(box);
        this.setHeader(_("Literary Clock"));

        // Enable Pango markup for labels
        this._quoteLabel.clutter_text.use_markup = true;
        this._sourceLabel.clutter_text.use_markup = true;

        // Set up clock
        this.clock = new CinnamonDesktop.WallClock();
        this.clock_notify_id = 0;

        // Set up settings
        this.settings = new Settings.DeskletSettings(this, this.metadata["uuid"], desklet_id);
        this.settings.bind("font-size", "fontSize", this._onSettingsChanged.bind(this));
        this.settings.bind("quote-color", "quoteColor", this._onSettingsChanged.bind(this));
        this.settings.bind("source-color", "sourceColor", this._onSettingsChanged.bind(this));

        // Load quotes (from cache or download)
        this._loadQuotes();
    }

    _isCacheValid() {
        try {
            if (!this.cacheFile.query_exists(null)) {
                return false;
            }

            let info = this.cacheFile.query_info('time::modified', Gio.FileQueryInfoFlags.NONE, null);
            let modifiedTime = info.get_modification_time().tv_sec;
            let currentTime = GLib.DateTime.new_now_local().to_unix();
            let age = currentTime - modifiedTime;

            return age < CACHE_MAX_AGE_SECONDS;
        } catch (e) {
            global.logError("Literary Quote Desklet: Error checking cache: " + e);
            return false;
        }
    }

    _loadQuotes() {
        if (this._isCacheValid()) {
            global.log("Literary Quote Desklet: Loading from cache");
            this._loadFromCache();
        } else {
            global.log("Literary Quote Desklet: Downloading fresh data");
            this._downloadQuotes();
        }
    }

    _loadFromCache() {
        this.cacheFile.load_contents_async(null, (source, result) => {
            try {
                let [success, contents] = source.load_contents_finish(result);

                if (success) {
                    let data = contents instanceof Uint8Array
                        ? new TextDecoder().decode(contents)
                        : contents.toString();

                    this._parseCSV(data);
                    this._updateQuote();
                } else {
                    global.logError("Literary Quote Desklet: Failed to load from cache");
                    this._downloadQuotes();
                }
            } catch (e) {
                global.logError("Literary Quote Desklet: Error loading from cache: " + e);
                this._downloadQuotes();
            }
        });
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

                        // Save to cache
                        this._saveToCache(contents);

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

    _saveToCache(contents) {
        try {
            // Create cache directory if it doesn't exist
            if (!this.cacheDir.query_exists(null)) {
                this.cacheDir.make_directory_with_parents(null);
            }

            // Write contents to cache file
            this.cacheFile.replace_contents(
                contents,
                null,
                false,
                Gio.FileCreateFlags.REPLACE_DESTINATION,
                null
            );

            global.log("Literary Quote Desklet: Saved to cache");
        } catch (e) {
            global.logError("Literary Quote Desklet: Error saving to cache: " + e);
        }
    }

    _htmlToPango(html) {
        if (!html) return "";

        let text = html;

        // Convert HTML line breaks to newlines
        text = text.replace(/<br\s*\/?>/gi, '\n');

        // Convert common HTML tags to Pango markup
        text = text.replace(/<strong>/gi, '<b>');
        text = text.replace(/<\/strong>/gi, '</b>');
        text = text.replace(/<em>/gi, '<i>');
        text = text.replace(/<\/em>/gi, '</i>');

        // Pango already supports <b>, <i>, <u>, <s>, so keep those as-is

        // Remove any other HTML tags we don't support
        // But be careful not to remove Pango tags
        text = text.replace(/<(?!\/?[bius]>)([^>]+)>/gi, '');

        // Escape special Pango characters that aren't part of tags
        // This is tricky - we need to escape &, <, > but only when they're not part of our markup
        // For now, let's handle common HTML entities
        text = text.replace(/&nbsp;/gi, ' ');
        text = text.replace(/&amp;/gi, '&');
        text = text.replace(/&lt;/gi, '<');
        text = text.replace(/&gt;/gi, '>');
        text = text.replace(/&quot;/gi, '"');
        text = text.replace(/&#39;/gi, "'");

        return text;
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
        this._quoteLabel.clutter_text.set_markup(GLib.markup_escape_text(message, -1));
        this._sourceLabel.clutter_text.set_markup("");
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
        if (timeStr === this.currentTime && this._quoteLabel.clutter_text.get_text() !== "") {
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

            // Convert HTML to Pango markup
            let quoteMarkup = this._htmlToPango(quoteText);
            let sourceMarkup = this._htmlToPango("— " + quoteData.source);

            this._quoteLabel.clutter_text.set_markup(quoteMarkup);
            this._sourceLabel.clutter_text.set_markup(sourceMarkup);
        } else {
            this._quoteLabel.clutter_text.set_markup(GLib.markup_escape_text("No quote found for " + timeStr, -1));
            this._sourceLabel.clutter_text.set_markup("");
        }
    }
}

function main(metadata, desklet_id) {
    return new LiteraryQuoteDesklet(metadata, desklet_id);
}
