
const homePage = document.getElementById("homePage");
const chatPage = document.getElementById("chatPage");
const pageTitle = document.getElementById("pageTitle");
const messages = document.getElementById("messages");
const userInput = document.getElementById("userInput");
const sendBtn = document.getElementById("sendBtn");

let activePanel = null;

function showHome() {
    closePanel();
    homePage.hidden = false;
    chatPage.hidden = true;
    pageTitle.textContent = "QUANTUM COMMAND CENTER";
}

function showChat() {
    closePanel();
    homePage.hidden = true;
    chatPage.hidden = false;
    pageTitle.textContent = "AI INTELLIGENCE";
    userInput.focus();
}

function notify(message) {
    const notice = document.getElementById("notice");
    notice.textContent = message;
    notice.classList.add("show");
    setTimeout(() => notice.classList.remove("show"), 2800);
}

function addMessage(text, type) {
    const bubble = document.createElement("div");
    bubble.className = "message " + type;

    if (type === "ai") {
        const sender = document.createElement("span");
        sender.className = "sender";
        sender.textContent = "CRIPTON";
        bubble.appendChild(sender);
    }

    const content = document.createElement("div");
    content.textContent = text;
    bubble.appendChild(content);

    messages.appendChild(bubble);
    messages.scrollTop = messages.scrollHeight;
    return bubble;
}

async function sendMessage() {
    const message = userInput.value.trim();
    if (!message || sendBtn.disabled) return;

    addMessage(message, "user");
    userInput.value = "";
    sendBtn.disabled = true;

    const loading = addMessage("CRIPTON is thinking...", "ai");

    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({message})
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Request failed.");

        loading.lastChild.textContent = data.reply;
    } catch (error) {
        loading.lastChild.textContent = "SYSTEM MESSAGE: " + error.message;
    } finally {
        sendBtn.disabled = false;
        messages.scrollTop = messages.scrollHeight;
        userInput.focus();
    }
}

userInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

async function checkConnection() {
    const dot = document.getElementById("statusDot");
    const topDot = document.getElementById("topStatusDot");
    const status = document.getElementById("statusText");
    const sidebar = document.getElementById("sidebarStatus");

    try {
        const response = await fetch("/api/health");
        const data = await response.json();
        const online = response.ok && data.installed;

        dot.classList.toggle("online", online);
        topDot.classList.toggle("online", online);
        status.textContent = online ? "AI ENGINE ONLINE" : "MODEL NOT FOUND";
        sidebar.textContent = online ? "SYSTEM ONLINE" : "ENGINE OFFLINE";
    } catch {
        dot.classList.remove("online");
        topDot.classList.remove("online");
        status.textContent = "OLLAMA OFFLINE";
        sidebar.textContent = "ENGINE OFFLINE";
    }
}

function closePanel() {
    const old = document.getElementById("criptonOverlay");
    if (old) old.remove();
    activePanel = null;
}

function createPanel(title, subtitle) {
    closePanel();

    const overlay = document.createElement("div");
    overlay.id = "criptonOverlay";
    overlay.className = "cripton-overlay";

    const windowBox = document.createElement("section");
    windowBox.className = "cripton-window";

    const heading = document.createElement("div");
    heading.className = "cripton-window-heading";

    const titleBox = document.createElement("div");
    const h = document.createElement("h2");
    h.textContent = title;
    const p = document.createElement("p");
    p.textContent = subtitle;
    titleBox.append(h, p);

    const close = document.createElement("button");
    close.className = "cripton-close";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close panel");
    close.onclick = closePanel;

    heading.append(titleBox, close);

    const content = document.createElement("div");
    content.className = "cripton-panel-content";

    windowBox.append(heading, content);
    overlay.appendChild(windowBox);
    overlay.addEventListener("click", event => {
        if (event.target === overlay) closePanel();
    });

    document.body.appendChild(overlay);
    activePanel = content;
    return content;
}

function makeField(placeholder, multiline = false) {
    const field = document.createElement(multiline ? "textarea" : "input");
    field.className = "cripton-field";
    field.placeholder = placeholder;
    if (multiline) field.rows = 5;
    return field;
}

function makeButton(label, action) {
    const button = document.createElement("button");
    button.className = "cripton-action";
    button.textContent = label;
    button.onclick = action;
    return button;
}

function makeOutput() {
    const output = document.createElement("pre");
    output.className = "cripton-output";
    output.textContent = "Your result will appear here.";
    return output;
}

async function openCreative(mode) {
    const isImage = mode === "image";
    const content = createPanel(
        isImage ? "IMAGE LAB" : "VIDEO LAB",
        isImage
            ? "Create detailed image-generation prompts with local AI."
            : "Turn your idea into a four-scene video storyboard."
    );

    const field = makeField(
        isImage ? "Describe the image you imagine..." :
                  "Describe the video you imagine...",
        true
    );
    const output = makeOutput();

    const run = makeButton("GENERATE WITH CRIPTON", async () => {
        const prompt = field.value.trim();
        if (!prompt) return notify("Enter a description first.");

        run.disabled = true;
        run.textContent = "PROCESSING...";

        try {
            const response = await fetch("/api/creative", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({mode, prompt})
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Failed.");

            output.textContent = data.result;
            notify("Result saved in History Centre.");
        } catch (error) {
            output.textContent = error.message;
        } finally {
            run.disabled = false;
            run.textContent = "GENERATE WITH CRIPTON";
        }
    });

    const copy = makeButton("COPY RESULT", async () => {
        try {
            await navigator.clipboard.writeText(output.textContent);
            notify("Copied.");
        } catch {
            notify("Clipboard access is unavailable.");
        }
    });

    content.append(field, run, output, copy);
}

async function openSpamScanner() {
    const content = createPanel(
        "CYBER SECURITY SCANNER",
        "Check suspicious email and SMS text locally."
    );

    const field = makeField("Paste the email or SMS message here...", true);
    const output = makeOutput();

    const run = makeButton("SCAN MESSAGE", async () => {
        const message = field.value.trim();
        if (!message) return notify("Paste a message first.");

        run.disabled = true;
        run.textContent = "SCANNING...";

        try {
            const response = await fetch("/api/scan", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({message})
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Scan failed.");

            const lines = [
                "RISK LEVEL: " + data.risk,
                "INDICATIVE SCORE: " + data.score + "/100",
                "",
                "OBSERVATIONS:",
                ...(data.reasons.length ? data.reasons.map(x => "• " + x) :
                    ["• No obvious warning patterns detected."]),
                "",
                "LINKS FOUND:",
                ...(data.links.length ? data.links : ["None detected."]),
                "",
                "ADVICE:",
                data.advice,
                "",
                "Note: This is a basic pattern scanner, not a guarantee."
            ];
            output.textContent = lines.join("\n");
            notify("Scan report saved in History Centre.");
        } catch (error) {
            output.textContent = error.message;
        } finally {
            run.disabled = false;
            run.textContent = "SCAN MESSAGE";
        }
    });

    content.append(field, run, output);
}

async function openPCControl() {
    const content = createPanel(
        "PC CONTROL",
        "Search and launch apps listed in your Windows Start Menu."
    );

    const command = makeField('Try: "Open Chrome"');
    const search = makeField("Filter installed applications...");
    const refresh = makeButton("REFRESH APP LIST", loadApps);
    const result = document.createElement("p");
    result.className = "cripton-result";
    result.textContent = "Loading applications...";

    const list = document.createElement("div");
    list.className = "cripton-app-list";

    const launchCommand = makeButton("RUN APP COMMAND", async () => {
        let name = command.value.trim();
        name = name.replace(/^open\s+/i, "").trim();
        if (!name) return notify("Enter an app name.");

        await launchApp(name, result);
        await loadApps();
    });

    async function loadApps() {
        list.replaceChildren();
        result.textContent = "Loading applications...";

        try {
            const response = await fetch("/api/apps");
            const data = await response.json();
            if (!response.ok) throw new Error("Could not load apps.");

            result.textContent = data.apps.length +
                " Start Menu shortcuts found.";

            data.apps.forEach(app => {
                const card = document.createElement("div");
                card.className = "cripton-app-card";

                const name = document.createElement("span");
                name.textContent = app.name;

                const button = makeButton("OPEN", async () => {
                    await launchApp(app.name, result);
                });

                card.append(name, button);
                list.appendChild(card);
            });

            filterApps();
        } catch (error) {
            result.textContent = error.message;
        }
    }

    function filterApps() {
        const query = search.value.toLowerCase();
        [...list.children].forEach(card => {
            card.hidden = !card.firstChild.textContent
                .toLowerCase().includes(query);
        });
    }

    search.addEventListener("input", filterApps);

    content.append(command, launchCommand, search, refresh, result, list);
    await loadApps();
}

async function launchApp(name, result) {
    result.textContent = "Sending launch request...";

    try {
        const response = await fetch("/api/apps/launch", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({name})
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Launch failed.");

        result.textContent = data.message;
        notify(data.message);
    } catch (error) {
        result.textContent = error.message;
        notify(error.message);
    }
}

async function openHistory() {
    const content = createPanel(
        "HISTORY CENTRE",
        "Your activity is stored locally on this PC."
    );

    const search = makeField("Search saved history...");
    const filter = document.createElement("select");
    filter.className = "cripton-field";

    [
        ["all", "All activity"],
        ["chat", "AI conversations"],
        ["image", "Image prompts"],
        ["video", "Video storyboards"],
        ["spam", "Spam scans"],
        ["pc", "PC Control"]
    ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        filter.appendChild(option);
    });

    const clear = makeButton("CLEAR SELECTED HISTORY", async () => {
        if (!confirm("Delete the selected saved history?")) return;

        const response = await fetch("/api/history/clear", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({section: filter.value})
        });

        if (response.ok) {
            notify("History cleared.");
            loadHistory();
        } else {
            notify("Could not clear history.");
        }
    });

    const list = document.createElement("div");
    list.className = "cripton-history-list";

    async function loadHistory() {
        list.replaceChildren();

        const params = new URLSearchParams({
            section: filter.value,
            q: search.value
        });

        try {
            const response = await fetch("/api/history?" + params);
            const data = await response.json();

            if (!response.ok) throw new Error("Could not load history.");

            if (!data.items.length) {
                const empty = document.createElement("p");
                empty.textContent = "No saved activity found.";
                list.appendChild(empty);
                return;
            }

            data.items.forEach(item => {
                const card = document.createElement("article");
                card.className = "cripton-history-card";

                const heading = document.createElement("div");
                heading.className = "cripton-history-title";
                heading.textContent =
                    item.section.toUpperCase() + " • " + item.title;

                const date = document.createElement("small");
                date.textContent = item.created_at;

                const input = document.createElement("p");
                input.textContent = "INPUT: " + item.input_text;

                const output = document.createElement("pre");
                output.textContent = "RESULT: " + item.output_text;

                const remove = makeButton("DELETE ENTRY", async () => {
                    if (!confirm("Delete this history entry?")) return;
                    const res = await fetch("/api/history/" + item.id, {
                        method: "DELETE"
                    });
                    if (res.ok) loadHistory();
                });

                card.append(heading, date, input, output, remove);
                list.appendChild(card);
            });
        } catch (error) {
            const message = document.createElement("p");
            message.textContent = error.message;
            list.appendChild(message);
        }
    }

    search.addEventListener("input", loadHistory);
    filter.addEventListener("change", loadHistory);

    content.append(search, filter, clear, list);
    await loadHistory();
}

function comingSoon(name) {
    const key = name.toLowerCase();

    if (key.includes("image")) return openCreative("image");
    if (key.includes("video")) return openCreative("video");
    if (key.includes("spam") || key.includes("security"))
        return openSpamScanner();
    if (key.includes("application") || key.includes("pc control"))
        return openPCControl();
    if (key.includes("history")) return openHistory();

    notify(name + " is not available yet.");
}

checkConnection();
