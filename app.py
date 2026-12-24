
from flask import Flask, render_template, request, jsonify
import requests
import sqlite3
import os
import re
from pathlib import Path
from datetime import datetime

app = Flask(__name__)

OLLAMA_URL = "http://127.0.0.1:11434"
MODEL = "llama3.2:3b"
DB_PATH = Path(__file__).with_name("cripton_history.db")

SYSTEM_PROMPT = """
You are CRIPTON, a helpful local AI assistant.
Be clear, friendly, accurate and practical.
You run locally through Ollama.
Never claim to have performed an action unless it actually happened.
"""

def db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection

def init_db():
    with db() as con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                section TEXT NOT NULL,
                title TEXT NOT NULL,
                input_text TEXT DEFAULT '',
                output_text TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
        """)

def save_history(section, title, input_text="", output_text=""):
    with db() as con:
        con.execute("""
            INSERT INTO history
            (section, title, input_text, output_text, created_at)
            VALUES (?, ?, ?, ?, ?)
        """, (
            section[:30],
            title[:150],
            input_text[:10000],
            output_text[:15000],
            datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        ))

def find_start_menu_apps():
    folders = [
        Path(os.environ.get("APPDATA", "")) /
        "Microsoft/Windows/Start Menu/Programs",
        Path(os.environ.get("PROGRAMDATA", "")) /
        "Microsoft/Windows/Start Menu/Programs"
    ]

    apps = []
    seen = set()

    for folder in folders:
        if not folder.exists():
            continue

        for root, dirs, files in os.walk(folder):
            dirs[:] = [d for d in dirs if d.lower() not in
                       ("startup",)]

            for filename in files:
                if not filename.lower().endswith(".lnk"):
                    continue

                path = Path(root) / filename
                name = path.stem

                if name.lower() not in seen:
                    seen.add(name.lower())
                    apps.append({
                        "name": name,
                        "path": str(path)
                    })

    apps.sort(key=lambda item: item["name"].lower())
    return apps

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/api/health")
def health():
    try:
        response = requests.get(
            f"{OLLAMA_URL}/api/tags",
            timeout=5
        )
        response.raise_for_status()

        models = response.json().get("models", [])
        installed = any(
            model.get("name", "").startswith(MODEL)
            for model in models
        )

        return jsonify({
            "status": "online",
            "model": MODEL,
            "installed": installed
        })

    except requests.RequestException:
        return jsonify({
            "status": "offline",
            "model": MODEL,
            "installed": False
        }), 503

@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json(silent=True) or {}
    message = str(data.get("message", "")).strip()

    if not message:
        return jsonify({"error": "Please enter a message."}), 400
    if len(message) > 4000:
        return jsonify({"error": "Message is too long."}), 400

    try:
        response = requests.post(
            f"{OLLAMA_URL}/api/chat",
            json={
                "model": MODEL,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": message}
                ],
                "stream": False
            },
            timeout=180
        )
        response.raise_for_status()
        reply = response.json()["message"]["content"]

        save_history("chat", message[:100], message, reply)
        return jsonify({"reply": reply})

    except requests.exceptions.ConnectionError:
        return jsonify({
            "error": "Ollama is not running. Please start Ollama."
        }), 503
    except requests.exceptions.Timeout:
        return jsonify({
            "error": "CRIPTON took too long to respond. Try again."
        }), 504
    except requests.RequestException:
        return jsonify({
            "error": "Unable to communicate with the AI engine."
        }), 502

@app.route("/api/creative", methods=["POST"])
def creative():
    data = request.get_json(silent=True) or {}
    mode = str(data.get("mode", "")).lower()
    prompt = str(data.get("prompt", "")).strip()

    if mode not in ("image", "video"):
        return jsonify({"error": "Unknown creative mode."}), 400
    if not prompt:
        return jsonify({"error": "Enter a description first."}), 400
    if len(prompt) > 3000:
        return jsonify({"error": "Description is too long."}), 400

    if mode == "image":
        instruction = (
            "Create a detailed image-generation prompt from this idea. "
            "Include subject, setting, lighting, composition, colour "
            "palette and visual style. Return the prompt only.\n\n"
        )
        section = "image"
        title = "Image prompt"
    else:
        instruction = (
            "Turn this idea into a short video storyboard with four "
            "scenes. For each scene include visuals, camera movement "
            "and action. Return a clear numbered storyboard.\n\n"
        )
        section = "video"
        title = "Video storyboard"

    try:
        response = requests.post(
            f"{OLLAMA_URL}/api/chat",
            json={
                "model": MODEL,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": instruction + prompt}
                ],
                "stream": False
            },
            timeout=180
        )
        response.raise_for_status()
        result = response.json()["message"]["content"]

        save_history(section, title, prompt, result)
        return jsonify({"result": result})

    except requests.RequestException:
        return jsonify({
            "error": "Could not contact Ollama. Check that it is running."
        }), 503

@app.route("/api/scan", methods=["POST"])
def scan():
    data = request.get_json(silent=True) or {}
    message = str(data.get("message", "")).strip()

    if not message:
        return jsonify({"error": "Paste an email or SMS to scan."}), 400
    if len(message) > 8000:
        return jsonify({"error": "Message is too long."}), 400

    checks = [
        (r"\b(urgent|immediately|act now|account suspended)\b",
         "Uses urgent or pressure-based language."),
        (r"\b(password|otp|one.time.password|pin)\b",
         "Mentions sensitive login information."),
        (r"\b(prize|lottery|winner|claim your reward)\b",
         "Contains a possible prize or reward lure."),
        (r"\b(bank details|credit card|verify your account)\b",
         "Requests financial or account verification."),
        (r"\b(send money|transfer money|payment required)\b",
         "Requests a payment or money transfer.")
    ]

    reasons = []
    for pattern, reason in checks:
        if re.search(pattern, message, re.IGNORECASE):
            reasons.append(reason)

    links = re.findall(r"https?://[^\s]+|www\.[^\s]+",
                       message, re.IGNORECASE)

    if links:
        reasons.append("Contains one or more web links.")

    score = min(100, len(reasons) * 22)

    if score >= 60:
        risk = "HIGH"
    elif score >= 22:
        risk = "MEDIUM"
    else:
        risk = "LOW"

    advice = (
        "Do not click links or share personal information. "
        "Verify the message using the organisation's official app "
        "or contact details."
        if risk != "LOW"
        else
        "No obvious warning pattern was detected. This does not prove "
        "the message is safe. Verify unexpected messages independently."
    )

    result = {
        "risk": risk,
        "score": score,
        "reasons": reasons,
        "links": links,
        "advice": advice
    }

    save_history("spam", "Spam scan", message, str(result))
    return jsonify(result)

@app.route("/api/apps")
def apps_list():
    return jsonify({"apps": find_start_menu_apps()})

@app.route("/api/apps/launch", methods=["POST"])
def launch_app():
    data = request.get_json(silent=True) or {}
    requested = str(data.get("name", "")).strip()

    if not requested or len(requested) > 120:
        return jsonify({"error": "Enter an application name."}), 400

    # Only launch shortcuts found in the Windows Start Menu.
    apps = find_start_menu_apps()
    match = next(
        (item for item in apps
         if item["name"].lower() == requested.lower()),
        None
    )

    if not match:
        return jsonify({
            "error": "App not found in the Start Menu list. "
                     "Refresh the app list and choose a listed app."
        }), 404

    try:
        if os.name != "nt":
            return jsonify({"error": "PC Control requires Windows."}), 400

        os.startfile(match["path"])
        save_history(
            "pc",
            "Launched " + match["name"],
            requested,
            "Windows Start Menu shortcut launched."
        )
        return jsonify({
            "success": True,
            "message": "Launch request sent for " + match["name"] + "."
        })

    except OSError:
        save_history(
            "pc",
            "Launch failed: " + match["name"],
            requested,
            "Windows could not open the shortcut."
        )
        return jsonify({"error": "Windows could not open this app."}), 500

@app.route("/api/history")
def history_list():
    section = request.args.get("section", "").strip().lower()
    query = request.args.get("q", "").strip()[:100]

    sql = "SELECT * FROM history WHERE 1=1"
    params = []

    if section and section != "all":
        sql += " AND section = ?"
        params.append(section)

    if query:
        sql += """
            AND (
                title LIKE ? OR input_text LIKE ? OR output_text LIKE ?
            )
        """
        like = "%" + query + "%"
        params.extend([like, like, like])

    sql += " ORDER BY id DESC LIMIT 300"

    with db() as con:
        rows = con.execute(sql, params).fetchall()

    return jsonify({"items": [dict(row) for row in rows]})

@app.route("/api/history/<int:item_id>", methods=["DELETE"])
def delete_history_item(item_id):
    with db() as con:
        cursor = con.execute(
            "DELETE FROM history WHERE id = ?", (item_id,)
        )

    if cursor.rowcount == 0:
        return jsonify({"error": "History item not found."}), 404

    return jsonify({"success": True})

@app.route("/api/history/clear", methods=["POST"])
def clear_history():
    data = request.get_json(silent=True) or {}
    section = str(data.get("section", "all")).lower()

    with db() as con:
        if section == "all":
            con.execute("DELETE FROM history")
        elif section in ("chat", "image", "video", "spam", "pc"):
            con.execute(
                "DELETE FROM history WHERE section = ?", (section,)
            )
        else:
            return jsonify({"error": "Invalid history section."}), 400

    return jsonify({"success": True})

init_db()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
