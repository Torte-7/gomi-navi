let model = null;
let garbageItems = [];
let selectedGarbage = null;

const imageInput = document.getElementById("imageInput");
const preview = document.getElementById("preview");
const analyzeButton = document.getElementById("analyzeButton");
const aiStatus = document.getElementById("aiStatus");

// AIの物体名と分別データの対応
// items が複数あるものは見た目で区別できないため、利用者に選んでもらう
const FOOD = { label: "食べ物", items: ["生ごみ"] };
const classMapping = {
    "bottle": { label: "ボトル", items: ["ペットボトル", "ガラスびん", "空き缶"] },
    "wine glass": { label: "グラス", items: ["ガラスびん"] },
    "book": { label: "本・紙類", items: ["紙類"] },
    "cup": { label: "カップ", items: ["食品容器", "空き缶"] },
    "bowl": { label: "容器", items: ["食品容器"] },
    "banana": FOOD,
    "apple": FOOD,
    "orange": FOOD,
    "broccoli": FOOD,
    "carrot": FOOD,
    "sandwich": FOOD,
    "hot dog": FOOD,
    "pizza": FOOD,
    "donut": FOOD,
    "cake": FOOD
};

// HTMLに安全に文字を表示する
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

// 分別データの読み込み
async function loadGarbageData() {
    const response = await fetch("data/garbage.json");

    if (!response.ok) {
        throw new Error("分別データを読み込めません。");
    }

    const data = await response.json();
    garbageItems = data.items;
}

// AIモデルの読み込み
async function loadAI() {
    try {
        aiStatus.textContent = "AIモデルを読み込んでいます（初回は約18MB）...";
        liveStatus.textContent = aiStatus.textContent;

        await tf.ready();

        model = await cocoSsd.load({
            base: "lite_mobilenet_v2",
            modelUrl: "model/model.json"
        });

        analyzeButton.disabled = false;
        aiStatus.textContent = "AIの準備が完了しました！";
        liveButton.disabled = false;
        liveStatus.textContent = "ボタンを押してカメラをゴミに向けてください。";

    } catch (error) {
        console.error(error);

        aiStatus.textContent =
            "AIの読み込みに失敗しました。インターネット接続を確認してください。";
        liveStatus.textContent = aiStatus.textContent;
    }
}

// 分別データを名前で取得
function findGarbage(name) {
    return garbageItems.find(item => item.name === name);
}

// 画像選択
imageInput.addEventListener("change", () => {
    const file = imageInput.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        aiStatus.textContent = "画像ファイルを選択してください。";
        return;
    }

    if (preview.src.startsWith("blob:")) {
        URL.revokeObjectURL(preview.src);
    }

    preview.src = URL.createObjectURL(file);
    preview.style.display = "block";

    document.getElementById("resultCard").hidden = true;
    document.getElementById("detailCard").hidden = true;

    analyzeButton.disabled = !model;
});

// AIによる画像認識
analyzeButton.addEventListener("click", async () => {
    if (!model || !preview.src) return;

    try {
        analyzeButton.disabled = true;
        analyzeButton.textContent = "AI判定中...";
        aiStatus.textContent = "画像を分析しています...";

        const predictions = await model.detect(preview);

        console.log("AI認識結果:", predictions);

        const validPrediction = predictions
            // 手や人など、ゴミ以外の検出は除く
            .filter(item => item.score >= 0.45 && classMapping[item.class])
            .sort((a, b) => b.score - a.score);

        if (validPrediction.length === 0) {
            showUnknown();
            return;
        }

        const prediction = validPrediction[0];

        const garbage = findGarbage(classMapping[prediction.class].items[0]);

        if (!garbage) {
            showUnknown();
            return;
        }

        selectedGarbage = garbage;

        showResult(
            garbage,
            prediction.score,
            prediction.class
        );

    } catch (error) {
        console.error(error);
        aiStatus.textContent = "画像認識中にエラーが発生しました。";
    } finally {
        analyzeButton.disabled = false;
        analyzeButton.textContent = "AIで分別判定する";
    }
});

// 認識結果を表示
function showResult(garbage, score, aiClass) {
    const resultCard = document.getElementById("resultCard");
    const result = document.getElementById("result");
    const detailButton = document.getElementById("detailButton");

    resultCard.hidden = false;

    result.innerHTML = `
    <div class="result-box">
      <h3>認識した物体：${escapeHTML(aiClass)}</h3>
      <h2>${escapeHTML(garbage.name)}</h2>
      <p>分別区分：<strong>${escapeHTML(garbage.category)}</strong></p>
      <p class="confidence">
        AI検出スコア：${(score * 100).toFixed(1)}%
      </p>
      <p>※検出スコアは分別の正確さを示すものではありません。</p>
      <p>素材や汚れなどを確認してください。</p>
    </div>
  `;

    detailButton.hidden = false;
    aiStatus.textContent = "AI判定が完了しました。";

    resultCard.scrollIntoView({
        behavior: "smooth"
    });
}

// 判定できない場合
function showUnknown() {
    selectedGarbage = null;

    document.getElementById("resultCard").hidden = false;
    document.getElementById("detailButton").hidden = true;

    document.getElementById("result").innerHTML = `
    <div class="notice">
      <h3>⚠️ 判定できませんでした</h3>
      <p>このゴミはAIで正しく認識できませんでした。</p>
      <p>下の手動検索からゴミの名前を入力してください。</p>
    </div>
  `;

    aiStatus.textContent = "手動検索をご利用ください。";

    document.getElementById("searchInput").focus();
}

// 詳細画面
document.getElementById("detailButton")
    .addEventListener("click", () => {
        if (!selectedGarbage) return;

        const item = selectedGarbage;

        document.getElementById("detailCard").hidden = false;

        document.getElementById("detailContent").innerHTML = `
      <div class="result-box">
        <h3>${escapeHTML(item.name)}</h3>
        <p>分別区分：${escapeHTML(item.category)}</p>

        <h4>捨て方</h4>
        <ol class="detail-list">
          ${item.method.map(step =>
            `<li>${escapeHTML(step)}</li>`
          ).join("")}
        </ol>

        <h4>注意事項</h4>
        <div class="notice">
          ${escapeHTML(item.caution)}
        </div>

        <p>
          ※実際に出す前に、お住まいの自治体の
          公式分別ルールを確認してください。
        </p>
      </div>
    `;

        document.getElementById("detailCard")
            .scrollIntoView({
                behavior: "smooth"
            });
    });

// 結果画面に戻る
document.getElementById("backButton")
    .addEventListener("click", () => {
        document.getElementById("detailCard").hidden = true;
        document.getElementById("resultCard")
            .scrollIntoView({
                behavior: "smooth"
            });
    });

// 手動検索
document.getElementById("searchButton")
    .addEventListener("click", searchGarbage);

document.getElementById("searchInput")
    .addEventListener("keydown", event => {
        if (event.key === "Enter") {
            searchGarbage();
        }
    });

function searchGarbage() {
    const keyword = document.getElementById("searchInput")
        .value.trim();

    const output = document.getElementById("searchResult");

    if (!keyword) {
        output.textContent = "ゴミの名前を入力してください。";
        return;
    }

    const item = garbageItems.find(garbage =>
        garbage.name.includes(keyword) ||
        garbage.keywords.some(word => word.includes(keyword))
    );

    if (!item) {
        output.textContent =
            "該当するゴミがありません。別の名前で検索してください。";
        return;
    }

    selectedGarbage = item;

    output.innerHTML = `
    <div class="result-box">
      <h3>${escapeHTML(item.name)}</h3>
      <p>分別区分：${escapeHTML(item.category)}</p>
      <button id="searchDetailButton">
        詳細を見る
      </button>
    </div>
  `;

    document.getElementById("searchDetailButton")
        .addEventListener("click", () => {
            document.getElementById("detailButton").click();
        });
}

document.getElementById("regionButton")
    .addEventListener("click", () => {
        document.getElementById("regionSelect").scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    });

// 地域設定の仮機能
document.getElementById("regionSelect")
    .addEventListener("change", event => {
        const region = event.target.value;
        const message = document.getElementById("regionMessage");

        if (region === "sapporo") {
            message.textContent =
                "札幌市が選択されました。正式な分別ルールとの連携は今後実装します。";
        } else {
            message.textContent = "地域未設定です。";
        }
    });

// ===== リアルタイム判定 =====
const LIVE_MIN_SCORE = 0.5;   // これ未満の検出は無視する
const LIVE_INTERVAL = 150;    // 判定と判定の間隔（ミリ秒）。電池と発熱を抑える
const LIVE_HISTORY = 5;       // 直近何回分の判定を見るか
const LIVE_CONFIRM = 3;       // そのうち何回一致したら結果を表示するか

const liveButton = document.getElementById("liveButton");
const liveStage = document.getElementById("liveStage");
const liveVideo = document.getElementById("liveVideo");
const liveCanvas = document.getElementById("liveCanvas");
const liveStatus = document.getElementById("liveStatus");
const liveResult = document.getElementById("liveResult");

let liveStream = null;
let liveSession = 0;          // 開始・停止のたびに増やし、古い処理を無効にする
let liveRunning = false;
let liveHistory = [];
let liveClass = null;         // 現在表示している物体
let resumeLive = false;

liveButton.addEventListener("click", () => {
    if (liveRunning) {
        stopLive("カメラを停止しました。");
    } else {
        startLive();
    }
});

async function startLive() {
    if (!model || liveRunning) return;

    if (!navigator.mediaDevices?.getUserMedia) {
        liveStatus.textContent = window.isSecureContext
            ? "このブラウザはカメラに対応していません。"
            : "カメラを使うには https:// のURLで開いてください。";
        return;
    }

    const session = ++liveSession;
    liveRunning = true;
    liveHistory = [];
    liveClass = null;
    liveResult.hidden = true;
    liveButton.textContent = "カメラを停止する";
    liveStatus.textContent = "カメラを起動しています...";

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
                facingMode: { ideal: "environment" },
                width: { ideal: 640 },
                height: { ideal: 480 }
            }
        });

        // 許可を待つ間に停止された場合
        if (session !== liveSession) {
            stream.getTracks().forEach(track => track.stop());
            return;
        }

        liveStream = stream;
        stream.getVideoTracks()[0].addEventListener("ended", () => {
            if (session === liveSession) {
                stopLive("カメラが切断されました。もう一度開始してください。");
            }
        });

        liveVideo.srcObject = stream;
        liveStage.hidden = false;
        await liveVideo.play();
        if (session !== liveSession) return;

        liveStatus.textContent = "ゴミを画面の中央に映してください。";
        document.getElementById("liveCard").scrollIntoView({ behavior: "smooth" });

        await runLive(session);
    } catch (error) {
        if (session !== liveSession) return;
        console.error(error);
        stopLive(cameraErrorMessage(error));
    }
}

function stopLive(message) {
    liveSession++;
    liveRunning = false;

    if (liveStream) {
        liveStream.getTracks().forEach(track => track.stop());
        liveStream = null;
    }

    liveVideo.srcObject = null;
    liveStage.hidden = true;
    liveButton.textContent = "カメラを開始する";
    liveStatus.textContent = message;
}

function cameraErrorMessage(error) {
    switch (error.name) {
        case "NotAllowedError":
            return "カメラを使えませんでした。許可した直後なら、もう一度開始を押してください。"
                + "それでも使えないときは、SafariやChromeで開くか、下の「写真で判定する」をご利用ください。";
        case "NotFoundError":
            return "カメラが見つかりません。";
        case "NotReadableError":
            return "カメラを起動できません。他のアプリが使用中でないか確認してください。";
        default:
            return "リアルタイム判定でエラーが発生しました。もう一度開始してください。";
    }
}

// 判定が終わってから次の判定を始めるので、遅い端末でも処理がたまらない
async function runLive(session) {
    while (session === liveSession) {
        if (liveVideo.readyState >= 2 && liveVideo.videoWidth > 0) {
            const predictions = await model.detect(liveVideo, 10, LIVE_MIN_SCORE);
            if (session !== liveSession) return;

            const targets = predictions.filter(item => classMapping[item.class]);
            const main = pickMainTarget(targets);

            drawBoxes(targets, main);
            updateLiveResult(main);
        }

        await new Promise(resolve => setTimeout(resolve, LIVE_INTERVAL));
    }
}

// 画面の中央に近く、スコアの高いものを案内の対象にする
function pickMainTarget(targets) {
    const width = liveVideo.videoWidth;
    const height = liveVideo.videoHeight;
    let best = null;
    let bestValue = -Infinity;

    for (const target of targets) {
        const [x, y, w, h] = target.bbox;
        const distance = Math.hypot(
            (x + w / 2) / width - 0.5,
            (y + h / 2) / height - 0.5
        );
        const value = target.score - distance;

        if (value > bestValue) {
            best = target;
            bestValue = value;
        }
    }

    return best;
}

function drawBoxes(targets, main) {
    // 端末の回転で映像の縦横が変わるため、毎回映像に合わせる
    liveCanvas.width = liveVideo.videoWidth;
    liveCanvas.height = liveVideo.videoHeight;

    const context = liveCanvas.getContext("2d");
    const fontSize = Math.round(Math.max(liveCanvas.width, liveCanvas.height) / 26);
    context.font = `bold ${fontSize}px sans-serif`;
    context.textBaseline = "middle";

    for (const target of targets) {
        const [x, y, w, h] = target.bbox;
        const isMain = target === main;
        const text = classMapping[target.class].label;
        const labelHeight = fontSize * 1.6;
        const labelWidth = context.measureText(text).width + fontSize;
        const left = Math.max(0, Math.min(x, liveCanvas.width - labelWidth));
        const top = Math.max(0, y - labelHeight);

        context.strokeStyle = isMain ? "#2fd673" : "#ffffff";
        context.lineWidth = isMain ? 5 : 2;
        context.strokeRect(x, y, w, h);

        context.fillStyle = isMain ? "#176b39" : "#000000aa";
        context.fillRect(left, top, labelWidth, labelHeight);
        context.fillStyle = "#ffffff";
        context.fillText(text, left + fontSize / 2, top + labelHeight / 2);
    }
}

// 1回だけの誤検出で表示が切り替わらないよう、複数回一致してから更新する
function updateLiveResult(main) {
    liveHistory.push(main ? main.class : null);
    if (liveHistory.length > LIVE_HISTORY) liveHistory.shift();

    if (!main) {
        if (liveHistory.length === LIVE_HISTORY && liveHistory.every(name => !name)) {
            setLiveStatus(liveClass
                ? "下は最後に見つけたゴミの捨て方です。"
                : "見つかりません。中央に大きく映すか、下の検索をご利用ください。");
        }
        return;
    }

    const count = liveHistory.filter(name => name === main.class).length;
    if (count < LIVE_CONFIRM) return;

    setLiveStatus(`「${classMapping[main.class].label}」を認識しています。`);

    // 同じ物体の間は書き換えず、選択中の素材とボタンを保つ
    if (main.class !== liveClass) {
        liveClass = main.class;
        showLiveResult(classMapping[main.class].items[0]);
    }
}

function setLiveStatus(text) {
    if (liveStatus.textContent !== text) liveStatus.textContent = text;
}

function showLiveResult(name) {
    const { items } = classMapping[liveClass];
    const garbage = findGarbage(name);
    if (!garbage) return;

    const choices = items.length > 1 ? `
      <p class="choice-title">見た目では区別できません。実物はどれですか？</p>
      <div class="choices">
        ${items.map(item => `
          <button class="choice" data-name="${escapeHTML(item)}"
            aria-pressed="${item === name}">${escapeHTML(item)}</button>`
        ).join("")}
      </div>` : "";

    liveResult.innerHTML = `
    ${choices}
    <div class="result-box">
      <h3>${escapeHTML(garbage.name)}</h3>
      <p>分別区分：<strong>${escapeHTML(garbage.category)}</strong></p>
      <ol class="detail-list">
        ${garbage.method.map(step => `<li>${escapeHTML(step)}</li>`).join("")}
      </ol>
      <div class="notice">${escapeHTML(garbage.caution)}</div>
      <p class="confidence">※お住まいの自治体の公式ルールを確認してください。</p>
    </div>
  `;
    liveResult.hidden = false;
}

liveResult.addEventListener("click", event => {
    const choice = event.target.closest(".choice");
    if (choice) showLiveResult(choice.dataset.name);
});

// 写真撮影とカメラを取り合わないよう、先に停止する
imageInput.addEventListener("click", () => {
    if (liveRunning) stopLive("写真判定のためカメラを停止しました。");
});

// 画面を離れたら停止し、戻ったら再開する
document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
        // 起動中（許可の確認中など）は止めない
        if (liveStream) {
            resumeLive = true;
            stopLive("カメラを一時停止しました。");
        }
    } else if (resumeLive) {
        resumeLive = false;
        startLive();
    }
});

// 初期化
async function initializeApp() {
    try {
        await loadGarbageData();
        await loadAI();
    } catch (error) {
        console.error(error);
        aiStatus.textContent =
            "初期化に失敗しました。ファイルと通信環境を確認してください。";
        liveStatus.textContent = aiStatus.textContent;
    }
}

initializeApp();