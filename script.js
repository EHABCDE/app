// =========================================================
// ERSTE HILFE ABC - HAUPTSKRIPT
// =========================================================

// Basis-URL des separaten "Aktuelle Lage"-Backends (Pollen/UV/Grippewelle-Proxy),
// läuft auf demselben VPS wie das Dozentenbuchungstool, eigener nginx-Pfad.
const LAGE_API_BASIS = "https://buchung.erste-hilfe-abc.de/lage-api";

// --- GIFTNOTRUFZENTRALEN NACH BUNDESLAND ---
// Quelle: BfR-Verzeichnis der Giftinformationszentren (bfr.bund.de) sowie
// kindergesundheit-info.de, Stand 08/2026. Berlin ist per Verwaltungs-
// vereinbarung (2025) auch für Brandenburg zuständig. Bitte von Johannes
// gegenprüfen, falls sich Zuständigkeiten ändern sollten.
// "tel" = Zielnummer fürs tel:-Attribut (ohne Leerzeichen), "anzeige" = les-
// bare Darstellung.
const GIFTNOTRUF_ZENTRALEN = {
    "Baden-Württemberg": { ort: "Freiburg", anzeige: "0761 19240", tel: "076119240" },
    "Bayern":            { ort: "München",  anzeige: "089 19240",  tel: "08919240" },
    "Berlin":            { ort: "Berlin",   anzeige: "030 19240",  tel: "03019240" },
    "Brandenburg":       { ort: "Berlin",   anzeige: "030 19240",  tel: "03019240" },
    "Bremen":            { ort: "Göttingen", anzeige: "0551 19240", tel: "055119240" },
    "Hamburg":           { ort: "Göttingen", anzeige: "0551 19240", tel: "055119240" },
    "Hessen":            { ort: "Mainz",    anzeige: "06131 19240", tel: "0613119240" },
    "Mecklenburg-Vorpommern": { ort: "Erfurt", anzeige: "0361 730730", tel: "0361730730" },
    "Niedersachsen":     { ort: "Göttingen", anzeige: "0551 19240", tel: "055119240" },
    "Nordrhein-Westfalen": { ort: "Bonn",   anzeige: "0228 19240", tel: "022819240" },
    "Rheinland-Pfalz":   { ort: "Mainz",    anzeige: "06131 19240", tel: "0613119240" },
    "Saarland":          { ort: "Mainz",    anzeige: "06131 19240", tel: "0613119240" },
    "Sachsen":           { ort: "Erfurt",   anzeige: "0361 730730", tel: "0361730730" },
    "Sachsen-Anhalt":    { ort: "Erfurt",   anzeige: "0361 730730", tel: "0361730730" },
    "Schleswig-Holstein": { ort: "Göttingen", anzeige: "0551 19240", tel: "055119240" },
    "Thüringen":         { ort: "Erfurt",   anzeige: "0361 730730", tel: "0361730730" }
};

// Fallback, falls Standort/Bundesland nicht ermittelt werden kann: Berlin
// (Charité) nimmt Anrufe bundesweit an und vermittelt bei Bedarf weiter.
const GIFTNOTRUF_FALLBACK = { ort: "Berlin", anzeige: "030 19240", tel: "03019240" };

// Findet die zuständige Giftnotrufzentrale zu einem von Nominatim gelieferten
// Bundesland-Namen. Nominatim liefert i.d.R. exakt die amtlichen Bundes-
// landnamen, daher zunächst exakter Treffer, sonst tolerantes Teilstring-
// Matching (z. B. falls mal "Freistaat Bayern" o.ä. zurückkommt).
function findeGiftnotruf(bundesland) {
    if (!bundesland) return null;
    if (GIFTNOTRUF_ZENTRALEN[bundesland]) return GIFTNOTRUF_ZENTRALEN[bundesland];

    const normalisiert = bundesland.trim().toLowerCase();
    for (const [land, zentrale] of Object.entries(GIFTNOTRUF_ZENTRALEN)) {
        if (normalisiert.includes(land.toLowerCase()) || land.toLowerCase().includes(normalisiert)) {
            return zentrale;
        }
    }
    return null;
}

// Merkt sich das zuletzt ermittelte Bundesland (bzw. null bei unbekanntem
// Standort), damit aktualisierePoisonCenterUI() nach einem Sprachwechsel
// erneut mit den gleichen Daten aufgerufen werden kann (siehe applyTranslations
// in lang.js) - sonst würde ein Sprachwechsel die schon ermittelte Giftnotruf-
// Zentrale wieder auf den "wird ermittelt..."-Platzhalter zurücksetzen.
let poisonUiWurdeInitialisiert = false;
let letztesErmitteltesBundesland = null;

// Aktualisiert alle Stellen in der App, an denen die zum Standort passende
// Giftnotrufzentrale angezeigt wird (Vergiftungs-Notfallscreen + Notruf-
// nummern-Übersicht). Fällt bei unbekanntem Standort auf die bundesweit
// erreichbare Berliner Zentrale zurück, statt eine falsche/stehen-
// gebliebene Nummer anzuzeigen.
function aktualisierePoisonCenterUI(bundesland) {
    poisonUiWurdeInitialisiert = true;
    letztesErmitteltesBundesland = bundesland;

    const zentrale = findeGiftnotruf(bundesland) || GIFTNOTRUF_FALLBACK;
    const istExakt = !!findeGiftnotruf(bundesland);

    const poisonDisplay = document.getElementById('poison-center-display');
    if (poisonDisplay) {
        const label = istExakt ? t('poisonCenterLabelExact') : t('poisonCenterLabelFallback');
        poisonDisplay.innerHTML = `
            ${label} <strong>${zentrale.ort}</strong><br>
            <a href="tel:${zentrale.tel}" style="color:#eafaf1; font-weight:bold; font-size:18px; text-decoration:underline;">${t('poisonCallLinkText').replace('{nummer}', zentrale.anzeige)}</a>
        `;
    }

    const poisonLocationInfo = document.getElementById('poison-location-info');
    if (poisonLocationInfo) {
        poisonLocationInfo.innerHTML = istExakt
            ? t('poisonLocationExact').replace('{bundesland}', bundesland).replace('{ort}', zentrale.ort)
            : t('poisonLocationFallback').replace('{ort}', zentrale.ort);
    }

    const poisonCallBtn = document.getElementById('poison-call-btn');
    if (poisonCallBtn) {
        poisonCallBtn.setAttribute('href', `tel:${zentrale.tel}`);
        poisonCallBtn.innerHTML = t('poisonCallBtnText').replace('{ort}', zentrale.ort).replace('{nummer}', zentrale.anzeige);
    }
}

// --- THEMEN-DATENBANK FÜR DIE STARTSEITE ---
// HINWEIS: "istEchterNotfall" steuert im Notfallmodus, ob unten die rote
// 112-Notruf-Leiste erscheint (true) oder stattdessen der Link zum
// "Notfall oder nicht?"-Check (false). Dies ist eine erste fachliche
// Einschätzung - bitte von Johannes (Notfallsanitäter) gegenprüfen und bei
// Bedarf anpassen, bevor es live geht! Themen ohne dieses Feld (die
// "isSpecial"-Einträge wie Feedback, Notrufnummern etc.) zeigen gar keine
// der beiden Leisten.
const topics = [
    // NEU: Wissens-Quiz (steht bewusst ganz vorne)
    { id: 'wissensquiz', title: '🧠 Quiz rund ums Kind', category: 'Quiz', isSpecial: true, specialBg: '#f3e8fd', specialBorder: '#8e44ad', specialColor: '#6c3483' },
    // NEU: Der Notfall-Check
    { id: 'notfallcheck', title: '❓ Notfall oder nicht?', category: 'Check', isSpecial: true, specialBg: '#fef9e7', specialBorder: '#f39c12', specialColor: '#d35400' },

    // Bestehende Themen
{ id: 'feedback', title: '💬 Feedback & Hilfe', category: 'Support', isSpecial: true, specialBg: '#ebf5fb', specialBorder: '#2980b9', specialColor: '#2980b9' },
    { id: 'reanimation', title: '🫀 Reanimation', category: 'Notfall', istEchterNotfall: true },
    { id: 'sids', title: '🛏️ Plötzlicher Kindstod', category: 'SIDS', istEchterNotfall: true },
    { id: 'fieberkrampf', title: '🌡️ Fieberkrampf', category: 'Krampf', istEchterNotfall: true },
    { id: 'insektenstich', title: '🐝 Stich im Mund / Schock', category: 'Allergie', istEchterNotfall: true },
    { id: 'insektenstich_allgemein', title: '🐝 Insektenstich & Allergie', category: 'Allergie', istEchterNotfall: false },
    { id: 'kleinteile', title: '🔋 Knopfzellen & Magnete', category: 'Verschlucken', istEchterNotfall: true },
    { id: 'verbrennung', title: '🔥 Verbrennung / Verbrühung', category: 'Hitze', istEchterNotfall: false },
    { id: 'pseudokrupp', title: '🗣️ Pseudokrupp-Anfall', category: 'Atemnot', istEchterNotfall: false },
    { id: 'vergiftung', title: '🧪 Vergiftungen', category: 'Gift', istEchterNotfall: true },
    { id: 'stuerze', title: '🤕 Sturz auf den Kopf', category: 'Trauma', istEchterNotfall: false },
    { id: 'strom', title: '⚡ Stromunfälle', category: 'Unfall', istEchterNotfall: true },
    { id: 'ertrinken', title: '🌊 Ertrinken', category: 'Wasser', istEchterNotfall: true },
    { id: 'verschlucken', title: '⚠️ Akutes Verschlucken', category: 'Atemnot', istEchterNotfall: true },

    {
        id: 'notrufnummern',
        title: '📞 Wichtige Notrufnummern',
        category: 'Notruf',
        isSpecial: true,
        specialBg: '#fadbd8',
        specialBorder: '#e74c3c',
        specialColor: '#78281f'
    },
    {
        id: 'notfallpass',
        title: '📋 Kinder-Notfallpass',
        category: 'Info',
        isSpecial: true,
        specialBg: '#e8f8f5',
        specialBorder: '#27ae60',
        specialColor: '#1e8449'
    }
];

// --- THEMEN-DATENBANK FÜR DIE ERWACHSENEN-STARTSEITE ---
// Wird nach und nach mit Themen befüllt (gleiche Struktur wie "topics" oben).
const adultTopics = [
    // NEU: Der Notfall-Check für Erwachsene
    { id: 'notfallcheck_erw', title: '❓ Notfall oder nicht?', category: 'Check', isSpecial: true, specialBg: '#fef9e7', specialBorder: '#f39c12', specialColor: '#d35400' },
    // Screens sind generisch (nicht kind-spezifisch) und werden 1:1 mit Baby & Kind geteilt.
    { id: 'feedback', title: '💬 Feedback & Hilfe', category: 'Support', isSpecial: true, specialBg: '#ebf5fb', specialBorder: '#2980b9', specialColor: '#2980b9' },

    { id: 'bewusstlosigkeit_erw', title: '😵 Bewusstlosigkeit & Seitenlage', category: 'Bewusstlosigkeit', istEchterNotfall: true },
    { id: 'reanimation_erw', title: '🫀 Reanimation & Defibrillation', category: 'Notfall', istEchterNotfall: true },
    { id: 'ersticken_erw', title: '🫁 Ersticken (Fremdkörper)', category: 'Atemnot', istEchterNotfall: true },
    { id: 'insektenstich_mund_erw', title: '🐝 Insektenstich im Mund/Rachen', category: 'Allergie', istEchterNotfall: true },
    { id: 'elektrounfall_erw', title: '⚡ Elektrounfälle', category: 'Unfall', istEchterNotfall: true },
    { id: 'schock_erw', title: '🆘 Schock', category: 'Kreislauf', istEchterNotfall: true },
    { id: 'allergie_erw', title: '🤧 Schwere allergische Reaktion', category: 'Allergie', istEchterNotfall: true },

    // Niederschwellige / alltägliche Themen
    { id: 'zahnverletzung_erw', title: '🦷 Zahnverletzung', category: 'Zahn', istEchterNotfall: false },
    { id: 'nasenbluten_erw', title: '🩸 Nasenbluten', category: 'Blutung', istEchterNotfall: false },
    { id: 'zeckenstich_erw', title: '🕷️ Zeckenstich', category: 'Zecke', istEchterNotfall: false },
    { id: 'wundversorgung_erw', title: '🩹 Wunden & Wundversorgung', category: 'Wunde', istEchterNotfall: false },
    { id: 'fremdkoerper_auge_erw', title: '👁️ Fremdkörper im Auge', category: 'Auge', istEchterNotfall: false },
    { id: 'tierbiss_erw', title: '🐕 Tierbissverletzung', category: 'Biss', istEchterNotfall: false },
    { id: 'gelenkverletzung_erw', title: '🦵 Prellung, Zerrung & Verstauchung', category: 'Gelenk', istEchterNotfall: false },
    { id: 'sonnenbrand_erw', title: '☀️ Sonnenbrand', category: 'Sonne', istEchterNotfall: false },
    { id: 'kopfverletzung_erw', title: '🤕 Kopfverletzung & Gehirnerschütterung', category: 'Kopf', istEchterNotfall: false },
    { id: 'starke_blutung_erw', title: '💥 Starke Blutung', category: 'Blutung', istEchterNotfall: true },
    { id: 'amputationsverletzung_erw', title: '✂️ Amputationsverletzung', category: 'Trauma', istEchterNotfall: true },
    { id: 'bauch_brustverletzung_erw', title: '🩻 Bauch- & Brustkorbverletzung', category: 'Trauma', istEchterNotfall: true },
    { id: 'knochenbruch_erw', title: '🦴 Knochenbruch', category: 'Knochen', istEchterNotfall: false },
    { id: 'hitzschlag_erw', title: '🥵 Hitzschlag & Sonnenstich', category: 'Hitze', istEchterNotfall: true },
    { id: 'unterkuehlung_erw', title: '🥶 Unterkühlung & Erfrierung', category: 'Kälte', istEchterNotfall: true },
    { id: 'verbrennung_erw', title: '🔥 Verbrennung & Verbrühung', category: 'Hitze', istEchterNotfall: false },
    { id: 'vergiftung_erw', title: '🧪 Vergiftung', category: 'Gift', istEchterNotfall: true },
    { id: 'veraetzung_erw', title: '⚗️ Verätzung (Haut & Auge)', category: 'Verätzung', istEchterNotfall: true },

    // Akute Erkrankungen
    { id: 'herzinfarkt_erw', title: '❤️‍🩹 Herzinfarkt', category: 'Herz', istEchterNotfall: true },
    { id: 'schlaganfall_erw', title: '🧠 Schlaganfall', category: 'Hirn', istEchterNotfall: true },
    { id: 'diabetes_erw', title: '🍬 Diabetischer Notfall', category: 'Zucker', istEchterNotfall: true },
    { id: 'sepsis_erw', title: '🦠 Sepsis (Blutvergiftung)', category: 'Infektion', istEchterNotfall: true },
    { id: 'bauchschmerz_erw', title: '🤢 Akute Baucherkrankung', category: 'Bauch', istEchterNotfall: false },
    { id: 'asthma_erw', title: '😮‍💨 Asthmaanfall', category: 'Atemnot', istEchterNotfall: true },
    { id: 'krampfanfall_erw', title: '⚡ Krampfanfall (Epilepsie)', category: 'Krampf', istEchterNotfall: true },

    {
        id: 'notrufnummern',
        title: '📞 Wichtige Notrufnummern',
        category: 'Notruf',
        isSpecial: true,
        specialBg: '#fadbd8',
        specialBorder: '#e74c3c',
        specialColor: '#78281f'
    }
];
// Start-Funktion beim Laden
document.addEventListener('DOMContentLoaded', () => {
    if (typeof initI18n === 'function') initI18n();
    initSeniorMode();
    renderTopics(topics);
    renderAdultTopics(adultTopics);
    initGeoLocation();
    aktualisiereGlobaleNotfallLeisten();

    // Deep-Links (z. B. per QR-Code im Buch auf #screen-pravention für den
    // Zuhause-Check): Falls die Seite mit einem Hash aufgerufen wird, der zu
    // einem echten Screen gehört, diesen direkt zeigen statt wie bisher
    // immer auf der Kategorie-Auswahl zu landen. isPopStateNavigation wird
    // kurz auf true gesetzt, damit showScreen() hier keinen zusätzlichen
    // Verlaufseintrag anlegt - der folgt gleich per replaceState unten.
    const deepLinkZielId = ermittleDeepLinkScreen();
    if (deepLinkZielId) {
        if (deepLinkZielId.endsWith('_erw') || deepLinkZielId === 'screen-erwachsene') {
            currentCategory = 'erwachsene';
        }
        isPopStateNavigation = true;
        showScreen(deepLinkZielId);
    }

    // Ersten Verlaufseintrag setzen, damit gleich beim ersten Zurück-Schritt
    // (Android-Geste bzw. Browser-Zurück-Button) etwas zum Zurückgehen zur
    // Verfügung steht, statt dass die App sofort verlassen wird.
    history.replaceState({ screenId: currentScreenId }, '', '#' + currentScreenId);

    // Tatsächliche Höhe der oben fixierten Kopfzeile messen und als CSS-Variable
    // bereitstellen, damit der "Zurück"-Button (siehe style.css, .back-btn)
    // beim Scrollen passgenau direkt darunter schweben kann, statt mit ihr zu
    // überlappen oder aus dem sichtbaren Bereich zu scrollen.
    aktualisiereHeaderHoehe();
    window.addEventListener('resize', aktualisiereHeaderHoehe);
    window.addEventListener('orientationchange', aktualisiereHeaderHoehe);
});

// Liefert die Ziel-Screen-ID aus dem URL-Hash zurück, wenn dieser auf einen
// tatsächlich existierenden Screen verweist (z. B. "#screen-pravention"),
// sonst null. Schützt davor, dass ein falscher/veralteter Hash (oder ein
// Hash, der aus Versehen auf ein anderes Element zeigt) zu einem leeren
// oder kaputten Bildschirm führt.
function ermittleDeepLinkScreen() {
    const hashId = location.hash.replace(/^#/, '');
    if (!hashId) return null;
    const ziel = document.getElementById(hashId);
    if (ziel && ziel.classList.contains('app-screen')) {
        return hashId;
    }
    return null;
}

// Zusätzliches Sicherheitsnetz: Falls sich NUR der Hash ändert, während die
// Seite schon offen ist (z. B. jemand bearbeitet die URL in der Adresszeile
// eines bereits geöffneten Tabs, oder ein Link wird in denselben Tab
// geladen), feuert der Browser kein DOMContentLoaded, aber ein hashchange -
// darauf reagieren wir hier genauso, damit Deep-Links immer funktionieren.
window.addEventListener('hashchange', () => {
    const zielId = ermittleDeepLinkScreen();
    if (zielId && zielId !== currentScreenId) {
        if (zielId.endsWith('_erw') || zielId === 'screen-erwachsene') {
            currentCategory = 'erwachsene';
        }
        isPopStateNavigation = true;
        showScreen(zielId);
    }
});

// Blendet die "Bewerte uns im Play Store"-Karte auf dem Feedback-Screen nur
// auf Android-Geräten ein - eine Play-Store-Bewertung ergibt auf iOS oder am
// Desktop keinen Sinn und würde dort nur verwirren (die Karte ist per Inline-
// Style standardmäßig ausgeblendet, siehe index.html/lang.js content_feedback).
function aktualisiereBewertungsHinweis() {
    const karte = document.getElementById('rate-us-card');
    if (!karte) return;
    const istAndroid = /Android/i.test(navigator.userAgent);
    karte.style.display = istAndroid ? 'block' : 'none';
}

function aktualisiereHeaderHoehe() {
    const header = document.getElementById('mode-switcher-container');
    const accessibilityBar = document.getElementById('accessibility-bar');
    if (header) {
        document.documentElement.style.setProperty('--header-height', header.offsetHeight + 'px');
    }
    // --header-total-height berücksichtigt zusätzlich die (ebenfalls fixiert
    // angedockte) Senioren-Modus-Leiste, damit der "Zurück"-Button (siehe
    // .back-btn in style.css) direkt darunter schwebt statt sie zu überlappen.
    const gesamtHoehe = (header ? header.offsetHeight : 0) + (accessibilityBar ? accessibilityBar.offsetHeight : 0);
    document.documentElement.style.setProperty('--header-total-height', gesamtHoehe + 'px');
}

// Rendert die Themen-Buttons auf der Startseite
function renderTopics(topicList) {
    const grid = document.getElementById('topics-grid');
    if (!grid) return;
    grid.innerHTML = '';

    // Das Wissens-Quiz gibt es bisher nur auf Deutsch (der geplante Kurs, auf den
    // die Ergebnis-Seite verweist, wird vorerst nicht auf Englisch angeboten) -
    // deshalb blenden wir die Kachel im Englischen aus, statt halbfertigen
    // Inhalt zu zeigen.
    const sichtbareTopics = topicList.filter(topic => !(topic.id === 'wissensquiz' && currentLang !== 'de'));

    sichtbareTopics.forEach(topic => {
        const btn = document.createElement('button');
        btn.className = topic.isSpecial ? 'topic-card special-card' : 'topic-card';
        if (topic.isSpecial) {
            btn.style.backgroundColor = topic.specialBg;
            btn.style.borderColor = topic.specialBorder;
            btn.style.color = topic.specialColor;
        }
        btn.innerHTML = `<strong>${topicTitle(topic)}</strong>`;
        btn.onclick = () => showScreen(`screen-${topic.id}`);
        grid.appendChild(btn);
    });
}

// Suche / Filterfunktion
function filterTopics() {
    const query = document.getElementById('search-input').value.toLowerCase();
    const filtered = topics.filter(top => topicTitle(top).toLowerCase().includes(query) || top.category.toLowerCase().includes(query));
    renderTopics(filtered);
}

// Rendert die Themen-Buttons auf der Erwachsenen-Startseite (gleiche Logik wie renderTopics)
function renderAdultTopics(topicList) {
    const grid = document.getElementById('topics-grid-erwachsene');
    if (!grid) return;
    grid.innerHTML = '';

    topicList.forEach(topic => {
        const btn = document.createElement('button');
        btn.className = topic.isSpecial ? 'topic-card special-card' : 'topic-card';
        if (topic.isSpecial) {
            btn.style.backgroundColor = topic.specialBg;
            btn.style.borderColor = topic.specialBorder;
            btn.style.color = topic.specialColor;
        }
        btn.innerHTML = `<strong>${topicTitle(topic)}</strong>`;
        btn.onclick = () => showScreen(`screen-${topic.id}`);
        grid.appendChild(btn);
    });
}

// Suche / Filterfunktion für die Erwachsenen-Themen
function filterAdultTopics() {
    const query = document.getElementById('search-input-erwachsene').value.toLowerCase();
    const filtered = adultTopics.filter(top => topicTitle(top).toLowerCase().includes(query) || top.category.toLowerCase().includes(query));
    renderAdultTopics(filtered);
}

// Bildschirm-Wechsel (Jetzt mit sauberen CSS-Klassen)
// Merkt sich zusätzlich, ob zuletzt "Baby & Kind" oder "Erwachsene" aktiv war,
// damit die "Zurück"-Buttons in den Notfall-Screens zur richtigen Startseite führen.
let currentCategory = 'kind';
let currentScreenId = 'screen-category';

// Wird kurzzeitig auf true gesetzt, während showScreen() als Reaktion auf ein
// popstate-Ereignis (Zurück-Geste/-Button) aufgerufen wird - verhindert, dass
// dabei ein neuer Verlaufseintrag gepusht wird (siehe Ende von showScreen()
// und der popstate-Listener weiter unten).
let isPopStateNavigation = false;

function showScreen(screenId) {
    if (screenId === 'screen-start') {
        currentCategory = 'kind';
    } else if (screenId === 'screen-erwachsene') {
        currentCategory = 'erwachsene';
    }

    document.querySelectorAll('.app-screen, #screen-start').forEach(s => {
        s.classList.add('screen-hidden');
        s.classList.remove('screen-active');
    });

    const target = document.getElementById(screenId);
    if (target) {
        target.classList.remove('screen-hidden');
        target.classList.add('screen-active');
        window.scrollTo(0, 0);

        // Fokus auf den neuen Bildschirm setzen, damit Screenreader- und
        // Tastatur-Nutzer beim Bildschirmwechsel nicht auf dem alten,
        // jetzt unsichtbaren Element "hängen bleiben".
        if (!target.hasAttribute('tabindex')) {
            target.setAttribute('tabindex', '-1');
        }
        target.focus({ preventScroll: true });
    }

    currentScreenId = screenId;
    aktualisiereGlobaleNotfallLeisten();

    if (screenId === 'screen-aktuelle-lage') {
        rendereAktuelleLage();
    }

    if (screenId === 'screen-verbandkasten') {
        vkInitScreen();
    }

    if (screenId === 'screen-notfallsteckbrief') {
        nsInitScreen();
    }

    if (screenId === 'screen-wissensquiz') {
        wqStart();
    }

    // Interaktive Checks IMMER frisch starten, wenn ihr Bildschirm (wieder)
    // geöffnet wird - sonst zeigt ein erneuter Aufruf (z. B. für eine andere
    // Person/Situation) kommentarlos noch das alte Ergebnis der letzten Nutzung
    // an, was in beide Richtungen gefährlich ist (falsche Entwarnung genauso
    // wie ein unnötiger falscher Alarm).
    if (screenId === 'screen-notfallcheck') resetNotfallCheck();
    if (screenId === 'screen-notfallcheck_erw') resetNotfallCheckErw();
    if (screenId === 'screen-kopfverletzung_erw') resetKopfverletzungCheck();
    if (screenId === 'screen-stuerze') resetKindSturzCheck();
    if (screenId === 'screen-feedback') aktualisiereBewertungsHinweis();

    // Browser-/App-Verlauf pflegen: jeder Bildschirmwechsel bekommt einen
    // eigenen Verlaufseintrag, damit die Zurück-Geste auf Android (innerhalb
    // der als TWA verpackten App) bzw. der Zurück-Button im Browser zum vorher
    // gezeigten Screen zurückführt, statt die App direkt zu verlassen bzw.
    // wirkungslos zu bleiben. Bei Navigation DURCH popstate (siehe Listener
    // unten) hier nichts erneut pushen, sonst entsteht eine Endlosschleife.
    if (!isPopStateNavigation) {
        history.pushState({ screenId: screenId }, '', '#' + screenId);
    }
    isPopStateNavigation = false;
}

// Reagiert auf die Android-Zurück-Geste (bzw. Browser-Zurück-Button): zeigt
// den zuvor besuchten Screen wieder an, statt dass die App verlassen wird.
window.addEventListener('popstate', (event) => {
    const zielScreen = (event.state && event.state.screenId) || 'screen-category';
    isPopStateNavigation = true;
    showScreen(zielScreen);
});

// =========================================================
// 🩹 VERBANDKASTEN-CHECK (lokale Speicherung + Push-Erinnerung)
// =========================================================
const VK_STORAGE_KEY = 'eh_abc_verbandkaesten';
const VK_PUSH_AKTIV_KEY = 'eh_abc_push_aktiv';
const VK_PUSH_API_BASIS = "https://buchung.erste-hilfe-abc.de/api/push";
const VK_STANDARD_VORLAUF_TAGE = 30;

function vkLadeAlle() {
    try {
        return JSON.parse(localStorage.getItem(VK_STORAGE_KEY)) || [];
    } catch (e) {
        return [];
    }
}

function vkSpeichereAlle(liste) {
    localStorage.setItem(VK_STORAGE_KEY, JSON.stringify(liste));
}

function vkTageBisAblauf(datumStr) {
    const heute = new Date();
    heute.setHours(0, 0, 0, 0);
    const ablauf = new Date(datumStr + 'T00:00:00');
    return Math.round((ablauf - heute) / (1000 * 60 * 60 * 24));
}

function vkRendereListe() {
    const container = document.getElementById('vk-liste');
    if (!container) return;
    const liste = vkLadeAlle();

    if (liste.length === 0) {
        container.innerHTML = `<p style="text-align:center; color:#64748b; font-size:14px;">${t('vkEmpty')}</p>`;
        return;
    }

    container.innerHTML = liste.map((vk, index) => {
        const tage = vkTageBisAblauf(vk.ablaufdatum);
        let statusFarbe = '#27ae60';
        let statusText = t('vkStatusValid').replace('{days}', tage);
        if (tage < 0) {
            statusFarbe = '#c0392b';
            statusText = t('vkStatusExpired');
        } else if (tage <= 60) {
            statusFarbe = '#e67e22';
            statusText = t('vkStatusExpiring').replace('{days}', tage);
        }

        const datumFormatiert = new Date(vk.ablaufdatum + 'T00:00:00').toLocaleDateString(currentLang === 'en' ? 'en-GB' : 'de-DE');

        return `
            <div class="vk-eintrag" style="border-left: 5px solid ${statusFarbe};">
                <div class="vk-eintrag-info">
                    <strong>${nsEscape(vk.name)}</strong>
                    <span style="color:${statusFarbe}; font-weight:600; font-size:13px;">${statusText}</span>
                    <span style="color:#94a3b8; font-size:12px;">${t('vkExpiryLabel')} ${datumFormatiert}</span>
                </div>
                <button class="vk-loeschen-btn" onclick="vkLoeschen('${vk.id}')" aria-label="${t('deleteLabel')}">🗑️</button>
            </div>
        `;
    }).join('');
}

function vkHinzufuegen(event) {
    event.preventDefault();
    const nameInput = document.getElementById('vk-name-input');
    const datumInput = document.getElementById('vk-datum-input');

    const name = nameInput.value.trim();
    const datum = datumInput.value;
    if (!name || !datum) return;

    const liste = vkLadeAlle();
    liste.push({
        id: 'vk_' + Date.now(),
        name: name,
        ablaufdatum: datum,
        vorlauf_tage: VK_STANDARD_VORLAUF_TAGE,
        erinnert_am: null
    });
    vkSpeichereAlle(liste);

    nameInput.value = '';
    datumInput.value = '';

    vkRendereListe();
    vkSyncMitServer();
}

function vkLoeschen(id) {
    const liste = vkLadeAlle().filter(vk => vk.id !== id);
    vkSpeichereAlle(liste);
    vkRendereListe();
    vkSyncMitServer();
}

function vkInitScreen() {
    vkRendereListe();
    const statusEl = document.getElementById('vk-push-status');
    if (statusEl && localStorage.getItem(VK_PUSH_AKTIV_KEY) === '1') {
        statusEl.textContent = t('vkPushActive');
    }
    // Sicherheitsnetz: bei jedem Öffnen des Screens den aktuellen Stand erneut
    // an den Server melden, falls ein früherer Sync (z. B. direkt nach dem
    // Aktivieren) mal nicht sauber durchgelaufen ist. vkSyncMitServer() tut
    // ohnehin nichts, wenn Push noch nicht aktiviert wurde.
    vkSyncMitServer();
}

// --- Push-Benachrichtigungen ---

function vkUrlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map(char => char.charCodeAt(0)));
}

async function vkErinnerungAktivieren() {
    const statusEl = document.getElementById('vk-push-status');

    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        if (statusEl) statusEl.textContent = t('vkPushUnsupported');
        return;
    }

    try {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
            if (statusEl) statusEl.textContent = t('vkPushDenied');
            return;
        }

        const reg = await navigator.serviceWorker.ready;
        let subscription = await reg.pushManager.getSubscription();

        if (!subscription) {
            const keyResponse = await fetch(`${VK_PUSH_API_BASIS}/vapid-public-key`);
            const { publicKey } = await keyResponse.json();
            subscription = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: vkUrlBase64ToUint8Array(publicKey)
            });
        }

        localStorage.setItem(VK_PUSH_AKTIV_KEY, '1');
        await vkSyncMitServer(subscription);

        if (statusEl) statusEl.textContent = t('vkPushActive');
    } catch (e) {
        console.error('Push-Aktivierung fehlgeschlagen:', e);
        if (statusEl) statusEl.textContent = t('vkPushFailed');
    }
}

async function vkSyncMitServer(subscriptionUebergabe) {
    if (localStorage.getItem(VK_PUSH_AKTIV_KEY) !== '1') return;

    try {
        let subscription = subscriptionUebergabe;
        if (!subscription && 'serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.ready;
            subscription = await reg.pushManager.getSubscription();
        }
        if (!subscription) return;

        await fetch(`${VK_PUSH_API_BASIS}/subscribe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                subscription: subscription.toJSON ? subscription.toJSON() : subscription,
                erinnerungen: vkLadeAlle()
            })
        });
    } catch (e) {
        console.error('Push-Sync fehlgeschlagen:', e);
    }
}

// =========================================================
// 🆔 NOTFALL-STECKBRIEF (rein lokal - wird NIEMALS an einen Server geschickt)
// =========================================================
const NS_STORAGE_KEY = 'eh_abc_notfallsteckbriefe';

function nsLadeAlle() {
    try {
        return JSON.parse(localStorage.getItem(NS_STORAGE_KEY)) || [];
    } catch (e) {
        return [];
    }
}

function nsSpeichereAlle(liste) {
    localStorage.setItem(NS_STORAGE_KEY, JSON.stringify(liste));
}

function nsInitScreen() {
    nsKarteSchliessen();
    nsFormSchliessen();
    nsRendereListe();
}

function nsAlter(geburtsdatum) {
    if (!geburtsdatum) return null;
    const heute = new Date();
    const geb = new Date(geburtsdatum + 'T00:00:00');
    let alter = heute.getFullYear() - geb.getFullYear();
    const vorGeburtstag = (heute.getMonth() < geb.getMonth()) ||
        (heute.getMonth() === geb.getMonth() && heute.getDate() < geb.getDate());
    if (vorGeburtstag) alter--;
    return alter;
}

// Escaped Nutzereingaben, bevor sie per innerHTML wieder ins DOM eingefügt
// werden - sowohl für normalen Text-Inhalt als auch für den Einsatz INNERHALB
// eines HTML-Attributs (z. B. href="tel:${nsEscape(telefon)}"). Wichtig: nur
// über textContent/innerHTML zu escapen reicht NICHT für Attribut-Kontexte,
// da Anführungszeichen dabei nicht kodiert werden - deshalb hier zusätzlich
// manuell ersetzt.
function nsEscape(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function nsRendereListe() {
    const container = document.getElementById('ns-liste');
    if (!container) return;
    const liste = nsLadeAlle();

    if (liste.length === 0) {
        container.innerHTML = `<p style="text-align:center; color:#64748b; font-size:14px;">${t('nsEmpty')}</p>`;
        return;
    }

    container.innerHTML = liste.map(p => {
        const alter = nsAlter(p.geburtsdatum);
        const alterText = alter !== null ? `, ${alter} ${t('nsYears')}` : '';
        return `
            <div class="ns-eintrag">
                <div class="ns-eintrag-info" onclick="nsKarteAnzeigen('${p.id}')">
                    <strong>${nsEscape(p.name)}${alterText}</strong>
                    <span>
                        ${p.allergien ? `<span class="ns-badge ns-badge-warn">⚠️ ${t('nsBadgeAllergies')}</span>` : ''}
                        ${p.medikation ? `<span class="ns-badge">💊 ${t('nsBadgeMedication')}</span>` : ''}
                    </span>
                </div>
                <div class="ns-eintrag-aktionen">
                    <button onclick="nsBearbeiten('${p.id}')" aria-label="${t('editLabel')}">✏️</button>
                    <button onclick="nsLoeschen('${p.id}')" aria-label="${t('deleteLabel')}">🗑️</button>
                </div>
            </div>
        `;
    }).join('');
}

function nsFormOeffnen() {
    document.getElementById('ns-edit-id').value = '';
    document.getElementById('ns-form').reset();
    document.getElementById('ns-form-titel').innerHTML = `➕ ${t('nsAddPerson')}`;
    document.getElementById('ns-form').style.display = 'block';
    document.getElementById('ns-neu-btn').style.display = 'none';
}

function nsFormSchliessen() {
    const form = document.getElementById('ns-form');
    const btn = document.getElementById('ns-neu-btn');
    if (form) { form.style.display = 'none'; form.reset(); }
    if (btn) btn.style.display = 'block';
}

function nsBearbeiten(id) {
    const person = nsLadeAlle().find(p => p.id === id);
    if (!person) return;

    document.getElementById('ns-edit-id').value = person.id;
    document.getElementById('ns-name-input').value = person.name || '';
    document.getElementById('ns-geburtsdatum-input').value = person.geburtsdatum || '';
    document.getElementById('ns-blutgruppe-input').value = person.blutgruppe || '';
    document.getElementById('ns-allergien-input').value = person.allergien || '';
    document.getElementById('ns-medikation-input').value = person.medikation || '';
    document.getElementById('ns-vorerkrankungen-input').value = person.vorerkrankungen || '';
    document.getElementById('ns-arzt-name-input').value = person.arzt_name || '';
    document.getElementById('ns-arzt-telefon-input').value = person.arzt_telefon || '';
    document.getElementById('ns-kontakt-name-input').value = person.kontakt_name || '';
    document.getElementById('ns-kontakt-telefon-input').value = person.kontakt_telefon || '';

    document.getElementById('ns-form-titel').innerHTML = `✏️ ${t('nsEditPerson')}`;
    document.getElementById('ns-form').style.display = 'block';
    document.getElementById('ns-neu-btn').style.display = 'none';
    document.getElementById('ns-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function nsSpeichern(event) {
    event.preventDefault();

    const editId = document.getElementById('ns-edit-id').value;
    const name = document.getElementById('ns-name-input').value.trim();
    if (!name) return;

    const daten = {
        name: name,
        geburtsdatum: document.getElementById('ns-geburtsdatum-input').value,
        blutgruppe: document.getElementById('ns-blutgruppe-input').value,
        allergien: document.getElementById('ns-allergien-input').value.trim(),
        medikation: document.getElementById('ns-medikation-input').value.trim(),
        vorerkrankungen: document.getElementById('ns-vorerkrankungen-input').value.trim(),
        arzt_name: document.getElementById('ns-arzt-name-input').value.trim(),
        arzt_telefon: document.getElementById('ns-arzt-telefon-input').value.trim(),
        kontakt_name: document.getElementById('ns-kontakt-name-input').value.trim(),
        kontakt_telefon: document.getElementById('ns-kontakt-telefon-input').value.trim()
    };

    let liste = nsLadeAlle();
    if (editId) {
        liste = liste.map(p => p.id === editId ? Object.assign({}, p, daten) : p);
    } else {
        liste.push(Object.assign({ id: 'ns_' + Date.now() }, daten));
    }
    nsSpeichereAlle(liste);

    nsFormSchliessen();
    nsRendereListe();
}

function nsLoeschen(id) {
    const liste = nsLadeAlle().filter(p => p.id !== id);
    nsSpeichereAlle(liste);
    nsRendereListe();
}

function nsKarteAnzeigen(id) {
    const person = nsLadeAlle().find(p => p.id === id);
    if (!person) return;

    const alter = nsAlter(person.geburtsdatum);
    const alterZeile = alter !== null ? `${alter} ${t('nsYears')}` : '';

    const zeile = (label, wert) => wert ? `
        <div class="ns-karte-zeile">
            <span class="ns-karte-label">${label}</span>
            <span class="ns-karte-wert">${nsEscape(wert)}</span>
        </div>` : '';

    const telZeile = (label, name, telefon) => telefon ? `
        <div class="ns-karte-zeile">
            <span class="ns-karte-label">${label}</span>
            <a href="tel:${nsEscape(telefon.replace(/\s/g, ''))}" class="ns-karte-tel">${name ? nsEscape(name) + ' – ' : ''}${nsEscape(telefon)}</a>
        </div>` : '';

    document.getElementById('ns-kartenansicht').innerHTML = `
        <button class="back-btn" onclick="nsKarteSchliessen()">⬅ ${t('nsBackToList')}</button>
        <div class="ns-grosskarte">
            <h2>${nsEscape(person.name)}</h2>
            ${alterZeile ? `<p class="ns-karte-alter">${alterZeile}</p>` : ''}
            ${zeile('🩸 ' + t('nsBloodType'), person.blutgruppe)}
            ${zeile('⚠️ ' + t('nsBadgeAllergies'), person.allergien)}
            ${zeile('💊 ' + t('nsBadgeMedication'), person.medikation)}
            ${zeile('🏥 ' + t('nsConditions'), person.vorerkrankungen)}
            ${telZeile('👨‍⚕️ ' + t('nsDoctor'), person.arzt_name, person.arzt_telefon)}
            ${telZeile('📞 ' + t('nsEmergencyContact'), person.kontakt_name, person.kontakt_telefon)}
        </div>
    `;

    document.getElementById('ns-liste').style.display = 'none';
    document.getElementById('ns-neu-btn').style.display = 'none';
    document.getElementById('ns-form').style.display = 'none';
    document.getElementById('ns-kartenansicht').style.display = 'block';
    window.scrollTo(0, 0);
}

function nsKarteSchliessen() {
    const karte = document.getElementById('ns-kartenansicht');
    if (karte) { karte.style.display = 'none'; karte.innerHTML = ''; }
    const liste = document.getElementById('ns-liste');
    if (liste) liste.style.display = 'block';
    const neuBtn = document.getElementById('ns-neu-btn');
    if (neuBtn) neuBtn.style.display = 'block';
}

// =========================================================
// 🚨 GLOBALE NOTRUF-/NOTFALLCHECK-LEISTE (THEMENABHÄNGIG)
// =========================================================
// Sucht das aktuell offene Thema in topics/adultTopics und liest dessen
// "istEchterNotfall"-Flag aus. isSpecial-Einträge (Feedback, Notrufnummern,
// die Check-Screens selbst, usw.) und unbekannte Screens liefern "undefined"
// und zeigen dadurch bewusst gar keine der beiden Leisten.
function holeNotfallStufe(screenId) {
    const alleThemen = topics.concat(adultTopics);
    const treffer = alleThemen.find(t => `screen-${t.id}` === screenId && !t.isSpecial);
    return treffer ? treffer.istEchterNotfall : undefined;
}

function aktualisiereGlobaleNotfallLeisten() {
    const main = document.getElementById('app-content');
    const notrufBar = document.getElementById('global-emergency-bar');
    const checkBar = document.getElementById('global-notfallcheck-bar');
    if (!main || !notrufBar || !checkBar) return;

    const istPanikModus = main.classList.contains('mode-panic');
    const stufe = holeNotfallStufe(currentScreenId);

    // Ziel-Screen für den Notfall-Check-Button IMMER aktuell halten, unabhängig
    // davon, ob die Leiste hier gerade eingeblendet wird - kopfverletzungAuswerten()
    // und kindSturzAuswerten() können sie nämlich auch außerhalb dieser Funktion
    // direkt sichtbar machen (z. B. im Lernmodus), und ohne onclick wäre der
    // Button dann tot (sichtbar, aber ohne Reaktion auf Antippen).
    const checkZielId = currentCategory === 'erwachsene' ? 'screen-notfallcheck_erw' : 'screen-notfallcheck';
    checkBar.onclick = () => showScreen(checkZielId);

    if (istPanikModus && stufe === true) {
        notrufBar.style.display = 'block';
        checkBar.style.display = 'none';
    } else if (istPanikModus && stufe === false) {
        notrufBar.style.display = 'none';
        checkBar.style.display = 'block';
    } else {
        notrufBar.style.display = 'none';
        checkBar.style.display = 'none';
    }
}

// Zurück zur zuletzt aktiven Startseite (Baby & Kind ODER Erwachsene)
function goToStart() {
    showScreen(currentCategory === 'erwachsene' ? 'screen-erwachsene' : 'screen-start');
}

// Zurück zur allerersten Auswahl (Baby/Kind vs. Erwachsene)
function goToCategoryChooser() {
    showScreen('screen-category');
}

// Notfall-Button: schaltet von überall in den Notfallmodus, im Notfallmodus
// selbst schaltet der gleiche Button wieder zurück in den Lernmodus.
function toggleEmergencyMode() {
    const main = document.getElementById('app-content');
    const btn = document.getElementById('emergency-toggle-btn');
    if (!main || !btn) return;

    const isPanicNow = main.classList.contains('mode-panic');

    if (isPanicNow) {
        // Zurück in den Lernmodus
        main.classList.remove('mode-panic');
        main.classList.add('mode-learn');
        btn.classList.remove('is-panic');
        // Als data-i18n-Span statt hart codiertem Text setzen, damit der Button
        // bei einem späteren Sprachwechsel weiterhin von applyTranslations()
        // aktualisiert wird (siehe lang.js) - vorher ging die Übersetzbarkeit
        // hier beim ersten Umschalten verloren.
        btn.innerHTML = '🚨 <span data-i18n="emergencyBtn">' + t('emergencyBtn') + '</span>';
    } else {
        // In den Notfallmodus wechseln
        main.classList.remove('mode-learn');
        main.classList.add('mode-panic');
        btn.classList.add('is-panic');
        btn.innerHTML = '📚 <span data-i18n="emergencyBtnBackToLearn">' + t('emergencyBtnBackToLearn') + '</span>';
    }

    aktualisiereGlobaleNotfallLeisten();
}

// --- SENIOREN-MODUS (größere Schrift & mehr Kontrast, siehe style.css) ---
// Wird geräteweit per localStorage gemerkt (wie die Sprachauswahl über
// LANG_STORAGE_KEY in lang.js), damit die Einstellung auch nach dem
// Schließen der App erhalten bleibt.
const SENIOR_MODE_STORAGE_KEY = 'eh_abc_senior_mode';

function toggleSeniorMode() {
    const istAktiv = document.body.classList.toggle('senior-mode');
    localStorage.setItem(SENIOR_MODE_STORAGE_KEY, istAktiv ? '1' : '0');
    aktualisiereSeniorModeButton(istAktiv);
    // Kopfzeilenhöhe kann sich durch die größeren Buttons ändern - den
    // "Zurück"-Button (siehe .back-btn in style.css) entsprechend nachziehen.
    aktualisiereHeaderHoehe();
}

function aktualisiereSeniorModeButton(istAktiv) {
    const btn = document.getElementById('senior-mode-toggle-btn');
    if (!btn) return;
    btn.classList.toggle('is-active', istAktiv);
    btn.setAttribute('aria-pressed', istAktiv ? 'true' : 'false');
}

// Beim Start die zuletzt gespeicherte Einstellung übernehmen (siehe Aufruf
// in DOMContentLoaded weiter unten).
function initSeniorMode() {
    const istAktiv = localStorage.getItem(SENIOR_MODE_STORAGE_KEY) === '1';
    document.body.classList.toggle('senior-mode', istAktiv);
    aktualisiereSeniorModeButton(istAktiv);
}

// Metronom für Reanimation (Lautstärke maximiert & schrillerer Ton für Kurse)
let metronomeInterval = null;

// Bringt ALLE Taktgeber-Buttons (Baby/Kind- und Erwachsenen-Reanimation) mit
// dem tatsächlichen Lauf-Zustand (metronomeInterval) in Einklang. Wird sowohl
// nach dem Umschalten hier aufgerufen als auch von applyTranslations() (siehe
// lang.js) nach jedem Sprachwechsel - sonst kann der Button nach einem
// Sprachwechsel während der Taktgeber läuft fälschlich wieder "Start" anzeigen,
// obwohl der Ton weiterläuft (ausgerechnet auf dem Reanimations-Screen).
function metronomeAktualisiereLabels() {
    const btns = document.querySelectorAll('.metronome-btn');
    const label = metronomeInterval ? t('metronomeStop') : t('metronomeStart');
    btns.forEach(btn => { btn.innerHTML = label; });
}

// Ein AudioContext wird über die Laufzeit der Seite wiederverwendet statt bei
// jedem Start/Stopp neu erzeugt - manche Browser (v. a. Safari) begrenzen die
// Anzahl gleichzeitig offener AudioContexts, und bei einer länger dauernden
// Reanimation mit mehrfachem Start/Stopp des Taktgebers würde sich das sonst
// aufsummieren.
let metronomeAudioCtx = null;

function toggleMetronome() {
    if (metronomeInterval) {
        clearInterval(metronomeInterval);
        metronomeInterval = null;
    } else {
        if (!metronomeAudioCtx) {
            metronomeAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
        } else if (metronomeAudioCtx.state === 'suspended') {
            metronomeAudioCtx.resume();
        }
        const audioCtx = metronomeAudioCtx;
        metronomeInterval = setInterval(() => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();

            // Auf 'square' (Rechteck) stellen – das klingt lauter und durchdringender bei Nebengeräuschen
            osc.type = 'square';
            osc.frequency.value = 880; // Etwas höherer Ton (880 Hz = A5) für bessere Wahrnehmbarkeit

            // Gain auf Maximum (1.0) für volle Lautstärke
            gain.gain.setValueAtTime(1.0, audioCtx.currentTime);

            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.08);
        }, (60 / 110) * 1000);
    }
    metronomeAktualisiereLabels();
}

// =========================================================
// 🤕 INTERAKTIVER WARNZEICHEN-CHECK: KOPFVERLETZUNG (ERWACHSENE)
// =========================================================
// Kopfverletzungen sind kein pauschaler Ja/Nein-Fall - deshalb hier ein
// eigener Warnzeichen-Check statt eines festen "istEchterNotfall"-Flags.
// Quelle der Kriterien: ärztliche Einschätzung von Johannes (Notfallsanitäter).
function kopfverletzungAuswerten() {
    const checks = document.querySelectorAll('#screen-kopfverletzung_erw .kopf-warnzeichen-check');
    const anzahlWarnzeichen = Array.from(checks).filter(cb => cb.checked).length;

    const ergebnisDiv = document.getElementById('kopf-warnzeichen-ergebnis');
    const notrufBar = document.getElementById('global-emergency-bar');
    const checkBar = document.getElementById('global-notfallcheck-bar');

    if (anzahlWarnzeichen > 0) {
        if (ergebnisDiv) {
            ergebnisDiv.innerHTML = t('kopfWarnzeichenGefunden');
        }
        // Überschreibt für diesen Screen die themenbasierte Voreinstellung:
        // die Warnzeichen sagen "echter Notfall", also Notruf-Leiste zeigen.
        if (notrufBar) notrufBar.style.display = 'block';
        if (checkBar) checkBar.style.display = 'none';
    } else {
        if (ergebnisDiv) {
            ergebnisDiv.innerHTML = t('kopfKeineWarnzeichen');
        }
        if (notrufBar) notrufBar.style.display = 'none';
        if (checkBar) checkBar.style.display = 'block';
    }
}

// Setzt den Kopfverletzungs-Check auf den Ausgangszustand zurück (alle Häkchen
// weg, Ergebnis geleert) - wird von showScreen() bei jedem (erneuten) Aufruf
// des Bildschirms ausgeführt, siehe Kommentar dort.
function resetKopfverletzungCheck() {
    document.querySelectorAll('#screen-kopfverletzung_erw .kopf-warnzeichen-check').forEach(cb => { cb.checked = false; });
    const ergebnisDiv = document.getElementById('kopf-warnzeichen-ergebnis');
    if (ergebnisDiv) ergebnisDiv.innerHTML = '';
}

// =========================================================
// 🤕 INTERAKTIVER WARNZEICHEN-CHECK: STURZ AUF DEN KOPF (BABY & KIND)
// =========================================================
// Gleiches Prinzip wie bei Erwachsenen, mit kindgerechten Kriterien
// (u. a. Beruhigbarkeit und tageszeitkonformes Verhalten).
function kindSturzAuswerten() {
    const checks = document.querySelectorAll('#screen-stuerze .kind-sturz-warnzeichen-check');
    const anzahlWarnzeichen = Array.from(checks).filter(cb => cb.checked).length;

    const ergebnisDiv = document.getElementById('kind-sturz-warnzeichen-ergebnis');
    const notrufBar = document.getElementById('global-emergency-bar');
    const checkBar = document.getElementById('global-notfallcheck-bar');

    if (anzahlWarnzeichen > 0) {
        if (ergebnisDiv) {
            ergebnisDiv.innerHTML = t('kindSturzWarnzeichenGefunden');
        }
        if (notrufBar) notrufBar.style.display = 'block';
        if (checkBar) checkBar.style.display = 'none';
    } else {
        if (ergebnisDiv) {
            ergebnisDiv.innerHTML = t('kindSturzKeineWarnzeichen');
        }
        if (notrufBar) notrufBar.style.display = 'none';
        if (checkBar) checkBar.style.display = 'block';
    }
}

// Setzt den Sturz-auf-den-Kopf-Check auf den Ausgangszustand zurück (alle
// Häkchen weg, Ergebnis geleert) - wird von showScreen() bei jedem (erneuten)
// Aufruf des Bildschirms ausgeführt, siehe Kommentar dort.
function resetKindSturzCheck() {
    document.querySelectorAll('#screen-stuerze .kind-sturz-warnzeichen-check').forEach(cb => { cb.checked = false; });
    const ergebnisDiv = document.getElementById('kind-sturz-warnzeichen-ergebnis');
    if (ergebnisDiv) ergebnisDiv.innerHTML = '';
}

// Merkt sich den zuletzt ermittelten Standort-Zustand, damit renderGeoAnzeigen()
// nach einem Sprachwechsel (siehe applyTranslations in lang.js) erneut mit den
// gleichen Daten aufgerufen werden kann, statt auf den Lade-Platzhalter
// zurückzuspringen oder in der alten Sprache stehen zu bleiben.
let geoUiWurdeInitialisiert = false;
let letzterGeoZustand = null; // { status: 'loading'|'success'|'error'|'unsupported', addressStatus, adresse, lat, lon }

// Rendert die Standort-Anzeige (Notruf-Leiste + beide Notfall-Check-Ergebnisse)
// anhand von letzterGeoZustand in der aktuell gewählten Sprache.
function renderGeoAnzeigen() {
    if (!letzterGeoZustand) return;

    const display = document.getElementById('geo-location-display');
    const checkGeoDisplay = document.getElementById('check-geo-display');
    const checkGeoDisplayErw = document.getElementById('checkerw-geo-display');

    let html;
    if (letzterGeoZustand.status === 'success') {
        let addressText;
        if (letzterGeoZustand.addressStatus === 'ok') {
            addressText = letzterGeoZustand.adresse;
        } else if (letzterGeoZustand.addressStatus === 'offline') {
            addressText = t('geoAdresseOfflineNurGps');
        } else {
            addressText = t('geoAdresseNichtGeladen');
        }
        html = t('geoLocationHtml')
            .replace('{adresse}', addressText)
            .replace('{lat}', letzterGeoZustand.lat)
            .replace('{lon}', letzterGeoZustand.lon);
    } else if (letzterGeoZustand.status === 'error') {
        html = t('geoNichtErmittelt');
    } else if (letzterGeoZustand.status === 'unsupported') {
        html = t('geoNichtUnterstuetzt');
    } else {
        html = t('geoWirdErmitteltVoll');
    }
    if (display) display.innerHTML = html;

    let htmlKurz;
    if (letzterGeoZustand.status === 'success') {
        htmlKurz = html;
    } else if (letzterGeoZustand.status === 'error') {
        htmlKurz = t('geoNichtErmitteltKurz');
    } else if (letzterGeoZustand.status === 'unsupported') {
        htmlKurz = t('geoNichtUnterstuetztKurz');
    } else {
        htmlKurz = t('geoWirdErmittelt');
    }
    if (checkGeoDisplay) checkGeoDisplay.innerHTML = htmlKurz;
    if (checkGeoDisplayErw) checkGeoDisplayErw.innerHTML = htmlKurz;
}

// Standortbestimmung mit Adresse, Koordinaten und Notruf-Hilfe
function initGeoLocation() {
    const display = document.getElementById('geo-location-display');

    if (navigator.geolocation && display) {
        geoUiWurdeInitialisiert = true;
        letzterGeoZustand = { status: 'loading' };
        renderGeoAnzeigen();

        navigator.geolocation.getCurrentPosition(
            async pos => {
                const lat = pos.coords.latitude;
                const lon = pos.coords.longitude;
                const latFormatted = lat.toFixed(4);
                const lonFormatted = lon.toFixed(4);

                let addressStatus = 'notfound';
                let adresse = '';
                let bundesland = '';

                try {
                    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`, {
                        headers: {
                            'Accept-Language': 'de'
                        }
                    });
                    const data = await response.json();
                    if (data && data.address) {
                        const road = data.address.road || data.address.pedestrian || '';
                        const houseNumber = data.address.house_number || '';
                        const postcode = data.address.postcode || '';
                        const city = data.address.city || data.address.town || data.address.village || '';
                        bundesland = data.address.state || '';

                        if (road || city) {
                            adresse = `${road} ${houseNumber}, ${postcode} ${city}`.trim();
                        } else {
                            adresse = data.display_name;
                        }
                        addressStatus = 'ok';
                    }
                } catch (e) {
                    addressStatus = 'offline';
                }

                // Aktuelle Lage (Pollen/UV/Grippewelle) unabhängig vom Adresstext laden -
                // Koordinaten reichen, Bundesland ist nur für schärferes Matching (optional).
                holeAktuelleLage(lat, lon, bundesland);

                letzterGeoZustand = { status: 'success', addressStatus, adresse, lat: latFormatted, lon: lonFormatted };
                renderGeoAnzeigen();

                // Zuständige Giftnotrufzentrale anhand des ermittelten Bundeslands anzeigen
                // (poisonDisplay wird dabei bewusst mit der Zentrale statt nur der Adresse
                // befüllt, siehe aktualisierePoisonCenterUI).
                aktualisierePoisonCenterUI(bundesland);
            },
            () => {
                letzterGeoZustand = { status: 'error' };
                renderGeoAnzeigen();

                // Ohne Standort auf bundesweit erreichbare Zentrale zurückfallen,
                // statt die "wird ermittelt..."-Platzhalter stehen zu lassen.
                aktualisierePoisonCenterUI(null);

                aktualisiereLageKachelFehler();
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );
    } else {
        geoUiWurdeInitialisiert = true;
        letzterGeoZustand = { status: 'unsupported' };
        renderGeoAnzeigen();
        aktualisierePoisonCenterUI(null);
        aktualisiereLageKachelFehler();
    }
}

// =========================================================
// 🌍 AKTUELLE LAGE (Saisonale Hinweise: Pollen, UV, Grippewelle)
// =========================================================
// Ruft das separate lage-api-Backend auf (CORS-Proxy vor DWD/RKI), zeigt
// eine Status-Kachel auf der Startseite (rot bei aktiver Warnung, grün wenn
// nichts vorliegt) und rendert die Detailliste inkl. Quellenangabe.
let aktuelleLageDaten = null;

async function holeAktuelleLage(lat, lon, bundesland) {
    try {
        const url = `${LAGE_API_BASIS}/api/lage?lat=${lat}&lon=${lon}&bundesland=${encodeURIComponent(bundesland || '')}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Antwort nicht ok');
        const daten = await response.json();
        aktuelleLageDaten = daten;
        aktualisiereLageKachel(daten);
    } catch (e) {
        aktualisiereLageKachelFehler();
    }
}

function aktualisiereLageKachel(daten) {
    const tile = document.getElementById('lage-status-tile');
    const icon = document.getElementById('lage-tile-icon');
    const title = document.getElementById('lage-tile-title');
    const subtitle = document.getElementById('lage-tile-subtitle');
    if (!tile) return;

    tile.classList.remove('lage-tile-calm', 'lage-tile-warning', 'lage-tile-neutral');

    if (daten.hat_warnung) {
        tile.classList.add('lage-tile-warning');
        if (icon) icon.textContent = '⚠️';
        if (title) title.textContent = 'Aktuelle Warnung für deine Region';
        if (subtitle) subtitle.textContent = 'Tippen für Details';
    } else {
        tile.classList.add('lage-tile-calm');
        if (icon) icon.textContent = '✅';
        if (title) title.textContent = 'Keine aktive Warnung für heute';
        if (subtitle) subtitle.textContent = 'Tippen für Pollen, UV-Index & mehr';
    }
    tile.style.display = 'flex';
}

function aktualisiereLageKachelFehler() {
    const tile = document.getElementById('lage-status-tile');
    const icon = document.getElementById('lage-tile-icon');
    const title = document.getElementById('lage-tile-title');
    const subtitle = document.getElementById('lage-tile-subtitle');
    if (!tile) return;

    tile.classList.remove('lage-tile-calm', 'lage-tile-warning');
    tile.classList.add('lage-tile-neutral');
    if (icon) icon.textContent = '📍';
    if (title) title.textContent = 'Aktuelle Lage nicht verfügbar';
    if (subtitle) subtitle.textContent = 'Standortfreigabe erforderlich';
    tile.style.display = 'flex';
}

function rendereAktuelleLage() {
    const container = document.getElementById('lage-liste');
    if (!container) return;

    if (!aktuelleLageDaten) {
        container.innerHTML = '<p style="text-align:center; color:#64748b;">Aktuell keine Daten verfügbar. Bitte Standortfreigabe im Browser prüfen.</p>';
        return;
    }

    const alleEintraege = [
        ...(aktuelleLageDaten.warnungen || []).map(e => ({ ...e, istWarnung: true })),
        ...(aktuelleLageDaten.hinweise || []).map(e => ({ ...e, istWarnung: false }))
    ];

    if (alleEintraege.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:#64748b;">Für deine Region liegen aktuell keine Hinweise vor.</p>';
        return;
    }

    container.innerHTML = alleEintraege.map(e => {
        // Backend-Werte (lage-api) vor dem Einfügen ins DOM escapen, statt
        // ungeprüft in innerHTML zu schreiben - selbst bei einer eigenen API
        // ist das die sichere Grundhaltung (z. B. falls eine Quelle mal
        // manipulierte Werte durchreicht). Bei quelle_url zusätzlich nur
        // http(s)-Links zulassen, um javascript:-URLs im href auszuschließen.
        let quelleUrl = '';
        try {
            const parsed = new URL(e.quelle_url, window.location.href);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                quelleUrl = parsed.href;
            }
        } catch (err) { /* ungültige URL -> kein Link */ }

        return `
        <div class="lage-card ${e.istWarnung ? 'lage-card-warnung' : 'lage-card-hinweis'}">
            <div class="lage-card-title">${e.istWarnung ? '⚠️' : 'ℹ️'} ${nsEscape(e.titel || '')}</div>
            <div class="lage-card-wert">${nsEscape(e.wert || '')}</div>
            <div class="lage-card-quelle">Quelle: <a href="${nsEscape(quelleUrl)}" target="_blank" rel="noopener">${nsEscape(e.quelle || 'Quelle')}</a></div>
        </div>
    `;
    }).join('');
}

function triggerEmergencyCall() {
    window.location.href = 'tel:112';
}

// =========================================================
// 🚦 LOGIK FÜR DEN "NOTFALL ODER NICHT" CHECK (3-A-Regel)
// =========================================================

function nextCheckStep(currentStepId, nextStepId, isEmergency) {
    // Aktuellen Schritt ausblenden
    document.getElementById(currentStepId).classList.add('screen-hidden');
    document.getElementById(currentStepId).classList.remove('screen-active');

    if (isEmergency) {
        // Bei einem Alarmzeichen direkt zum Notfall-Ergebnis springen
        document.getElementById('check-result-emergency').classList.remove('screen-hidden');
        document.getElementById('check-result-emergency').classList.add('screen-active');
    } else {
        // Ansonsten zum nächsten regulären Schritt
        document.getElementById(nextStepId).classList.remove('screen-hidden');
        document.getElementById(nextStepId).classList.add('screen-active');
    }
}

function resetNotfallCheck() {
    // Alle Container verstecken
    const steps = ['check-step-1', 'check-step-2', 'check-step-3', 'check-step-4', 'check-result-emergency', 'check-result-relax'];
    steps.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.classList.add('screen-hidden');
            el.classList.remove('screen-active');
        }
    });

    // Schritt 1 wieder anzeigen
    document.getElementById('check-step-1').classList.remove('screen-hidden');
    document.getElementById('check-step-1').classList.add('screen-active');
}

// =========================================================
// 🚦 LOGIK FÜR DEN "NOTFALL ODER NICHT" CHECK – ERWACHSENE
// (3-A-Regel + Alarmsignale + Bauchgefühl)
// =========================================================

function nextCheckStepErw(currentStepId, nextStepId, isEmergency) {
    // Aktuellen Schritt ausblenden
    document.getElementById(currentStepId).classList.add('screen-hidden');
    document.getElementById(currentStepId).classList.remove('screen-active');

    if (isEmergency) {
        // Bei einem Alarmzeichen direkt zum Notfall-Ergebnis springen
        document.getElementById('checkerw-result-emergency').classList.remove('screen-hidden');
        document.getElementById('checkerw-result-emergency').classList.add('screen-active');
    } else {
        // Ansonsten zum nächsten regulären Schritt
        document.getElementById(nextStepId).classList.remove('screen-hidden');
        document.getElementById(nextStepId).classList.add('screen-active');
    }
}

function resetNotfallCheckErw() {
    // Alle Container verstecken
    const steps = ['checkerw-step-1', 'checkerw-step-2', 'checkerw-step-3', 'checkerw-step-4', 'checkerw-step-5', 'checkerw-result-emergency', 'checkerw-result-relax'];
    steps.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.classList.add('screen-hidden');
            el.classList.remove('screen-active');
        }
    });

    // Schritt 1 wieder anzeigen
    document.getElementById('checkerw-step-1').classList.remove('screen-hidden');
    document.getElementById('checkerw-step-1').classList.add('screen-active');
}

// =========================================================
// 🛡️ PRÄVENTIONS-CHECK MIT OPTIMIERTEN EMPFEHLUNGEN
// =========================================================

// =========================================================
// 🛡️ PRÄVENTIONS- CHECK & EMPFEHLUNGEN (VOLLSTÄNDIG)
// =========================================================

const riskQuestions = [
    // --- FLUR, AUSSEN & HAUSTÜR ---
    {
        id: "hallway_doors",
        condition: (cfg) => cfg.stage !== "baby",
        title: "🚪 Haustür & Zugang zur Straße gesichert",
        text: "Ist die Haustür stets abgeschlossen oder mit Kette/Riegel gesichert und die Gartenpforte unzugänglich?",
        tip: "Verhindert, dass dein Kind unbemerkt auf die Straße läuft oder Fremde unbemerkt hineinkommen.",
        explanation: "Sobald Kinder laufen lernen, ziehen sie an Türgriffen. Ein Sicherheitsriegel oder ein Karabiner an der Gartenpforte sorgt dafür, dass die Kleinen nicht unachtsam auf die Straße rennen.",
        amazonText: "👉 Schau dir mal diese einfachen Türknaufsperren an – haben bei uns super funktioniert →",
        amazonLink: "https://www.amazon.de/s?k=tuerknaufsperre+kindersicherung&tag=ehabc-21"
    },
    {
        id: "tripping_hazards",
        condition: (cfg) => cfg.stage === "baby" || cfg.stage === "crawler",
        title: "👟 Stolperfallen im Flur & auf Laufwegen",
        text: "Sind lose Fußmatten, Läufer oder Deko-Gegenstände auf deinen täglichen Laufwegen geräumt?",
        tip: "Solange du dein Baby trägst, ist jeder Ausrutscher eine direkte Gefahr für euch beide.",
        explanation: "Solange das Kind regelmäßig getragen wird, führen kleine Stolperfallen schnell zu schweren Stürzen. Verstau lose Teppiche oder sichere sie mit Antirutschmatten.",
        amazonText: "👉 Ich nutze diese rutschfesten Teppichunterlagen zu Hause – hält bombenfest →",
        amazonLink: "https://www.amazon.de/s?k=teppich+anti+rutsch+unterlage&tag=ehabc-21"
    },

    // --- KÜCHE & ESSZIMMER ---
    {
        id: "cooktop_guard",
        condition: (cfg) => cfg.stage === "toddler" || cfg.stage === "crawler",
        title: "🍳 Herdgitter & Ofenschloss",
        text: "Ist ein Herdschutzgitter angebracht und das Backofenschloss gesichert?",
        tip: "Herde und Töpfe sind Hauptursachen für schwere Verbrühungen im Kleinkindalter.",
        explanation: "Beim Hochziehen greifen Kinder nach Topfgriffen oder schalten Herde ein. Ein Herdschutzgitter blockiert den Zugriff zuverlässig.",
        amazonText: "👉 Wir hatten ein solches Herdschutzgitter ohne Bohren im Einsatz – echt goldwert →",
        amazonLink: "https://www.amazon.de/s?k=herdschutzgitter+ohne+bohren&tag=ehabc-21"
    },
    {
        id: "high_chair",
        condition: (cfg) => cfg.stage !== "baby",
        title: "🪑 Hochstuhl-Sicherung & Gurt",
        text: "Wird dein Kind im Hochstuhl konsequent angeschnallt und steht der Stuhl kippsicher?",
        tip: "Kinder drücken sich mit den Füßen am Esstisch ab und kippen mitsamt Stuhl nach hinten.",
        explanation: "Stürze aus dem Hochstuhl gehören zu den häufigsten Kopftraumata im Alter von 1–2 Jahren. Im Hochstuhl immer den Schrittgurt schließen!",
        amazonText: "👉 Schau dir mal diesen universellen 5-Punkt-Gurt für Kinderstühle an →",
        amazonLink: "https://www.amazon.de/s?k=hochstuhl+5+punkt+gurt&tag=ehabc-21"
    },
    {
        id: "fridge_alcohol",
        condition: (cfg) => cfg.stage === "toddler",
        title: "🍾 Alkohol & Kühlschrank gesichert",
        text: "Stehen alkoholische Getränke hoch oben und ist der Kühlschrank gegen ungewolltes Öffnen geschützt?",
        tip: "Schon wenige Schlucke hochprozentiger Alkohol führen bei Kleinkindern zu schweren Vergiftungen und Unterzuckerung.",
        explanation: "Kinder verwechseln bunte Flaschen oder Mixgetränke mit Saft. Alkohol gehört unzugänglich verschlossen.",
        amazonText: "👉 Solche dezenten Kühlschrankschlösser klappen super und verhindern Frust →",
        amazonLink: "https://www.amazon.de/s?k=kuehlschrank+kindersicherung&tag=ehabc-21"
    },

    // --- BAD & HYGIENE ---
    {
        id: "bath_mats",
        condition: (cfg) => true,
        title: "🧼 Anti-Rutsch-Matte in Wanne & Dusche",
        text: "Liegen in der Badewanne und Dusche rutschfeste Gummimatten?",
        tip: "Verhindert böse Platzwunden am Hinterkopf beim Badespaß.",
        explanation: "Nasse Fliesen und Acrylwannen werden spiegelglatt. Eine einfache Antirutschmatte gibt kleinen Füßen beim Stehen sofort Halt.",
        amazonText: "👉 Diese süßen Anti-Rutsch-Sticker für die Wanne haben meine Kinder geliebt →",
        amazonLink: "https://www.amazon.de/s?k=antirutschmatte+badewanne+kinder&tag=ehabc-21"
    },
    {
        id: "toilet_chem",
        condition: (cfg) => cfg.stage !== "baby",
        title: "🚽 WC-Duftsteine & Reinigungsmittel",
        text: "Wurden WC-Duftsteine/Urinsteinentferner entfernt oder der Toilettendeckel gesichert?",
        tip: "Toilettensteine enthalten giftige Chemikalien, die Kleinkinder sofort am Mund testen.",
        explanation: "Die bunten Steine im WC wirken faszinierend auf Kinder. Verzichte während der Kleinkindphase komplett auf diese Einhänger.",
        amazonText: "👉 Falls du den WC-Deckel sichern willst: Diese Klickschlösser sind genial →",
        amazonLink: "https://www.amazon.de/s?k=toilettendeckel+kindersicherung&tag=ehabc-21"
    },

    // --- WOHNZIMMER & ELEKTRO ---
    {
        id: "sockets",
        condition: (cfg) => true,
        title: "🔌 Steckdosen in Bodennähe",
        text: "Sind alle erreichbaren Steckdosen mit Dreh- oder Schraubsicherungen versehen?",
        tip: "Steckdosen wirken wie Magnete. Kindersicherungen verhindern lebensgefährliche Stromschläge.",
        explanation: "Sobald Kinder krabbeln, erforschen sie Löcher in Bodennähe. Ungesicherte Steckdosen sind eine der größten Gefahrenquellen im Haushalt.",
        amazonText: "👉 Ich habe damals direkt dieses 20er-Pack Steckdosensicherungen verbaut – sitzt perfekt →",
        amazonLink: "https://www.amazon.de/s?k=steckdosensicherung+zum+drehen&tag=ehabc-21"
    },
    {
        id: "furniture_anchors",
        condition: (cfg) => cfg.stage !== "baby",
        title: "🧱 Regale & Schränke an Wand befestigt",
        text: "Sind freistehende Schränke, Regale und Kommoden im oberen Drittel fest an der Wand verankert?",
        tip: "Beim Klettern oder Schubladenaufziehen verlagert sich der Schwerpunkt – das Möbelstück kippt!",
        explanation: "Kippende Möbel verursachen schwerste Schädel- und Brustkorbverletzungen. Dübel Regale immer fest an der Wand an.",
        amazonText: "👉 Schau dir diese unsichtbaren Möbel-Kippsicherungen an – einfach zu montieren →",
        amazonLink: "https://www.amazon.de/s?k=moebel+kippsicherung+kindersicherung&tag=ehabc-21"
    },
    {
        id: "fireplace_guard",
        condition: (cfg) => cfg.fireplace && cfg.stage !== "baby",
        title: "🔥 Kaminofen & Zündmittel",
        text: "Ist der Kamin mit einem Schutzgitter umzäunt und sind Feuerzeuge komplett unerreichbar?",
        tip: "Kaminscheiben werden extrem heiß – das Berühren führt sofort zu drittgradigen Verbrennungen.",
        explanation: "Neben der Verbrennungsgefahr am Glas sind Streichhölzer und Grillanzünder toxisch und brandgefährlich.",
        amazonText: "👉 Ein solches Kaminschutzgitter mit Tür nutzen wir in der Heizperiode – sehr stabil →",
        amazonLink: "https://www.amazon.de/s?k=kaminschutzgitter+kinder&tag=ehabc-21"
    },

    // --- KINDER- & SCHLAFZIMMER ---
    {
        id: "baby_sids",
        condition: (cfg) => cfg.stage === "baby",
        title: "🛏️ Sichere Schlafumgebung (SIDS-Schutz)",
        text: "Schläft dein Baby im Schlafsack auf einer festen Matratze – ohne Kissen, Nestchen, Felle oder Kuscheltiere?",
        tip: "Verhindert Überwärmung und das Verlegen der Atempfade im Bettchen.",
        explanation: "Keine Decken oder Kissen im ersten Lebensjahr! Babys regulieren ihre Wärme über den Kopf und dürfen nicht überhitzen.",
        amazonText: "👉 Wir haben immer diese atmungsaktiven Baby-Schlafsäcke verwendet – absolut top →",
        amazonLink: "https://www.amazon.de/s?k=baby+schlafsack+atmungsaktiv&tag=ehabc-21"
    },
    {
        id: "cords_blind",
        condition: (cfg) => cfg.stage !== "baby",
        title: "🧵 Schnüre von Jalousien & Vorhängen",
        text: "Sind Schnüre von Rollos, Jalousien oder Kordeln unzugänglich weit oben aufgewickelt?",
        tip: "Strangulationsgefahr! Kinder verfangen sich beim Spielen schnell in herabhängenden Schlingen.",
        explanation: "Lange Schnüre auf Kinderhöhe sind eine unterschätzte Gefahr. Wickel sie auf Kordelwickler auf oder kürze sie.",
        amazonText: "👉 Diese kleinen Schnurwickler fürs Fenster machen die Kordeln sofort sicher →",
        amazonLink: "https://www.amazon.de/s?k=schnurwickler+jalousie+kindersicherung&tag=ehabc-21"
    },
    {
        id: "doors_windows",
        condition: (cfg) => cfg.stage !== "baby",
        title: "🚪 Fenster, Türen & Kanten",
        text: "Sind Fenstergriffe abschließbar, Türstopper angebracht und Tischecken abgepolstert?",
        tip: "Verhindert Stürze aus dem Fenster, eingeklemmte Finger und Platzwunden am Kopf.",
        explanation: "Fenstergriffe im Baumarkt gegen abschließbare Ausführungen tauschen. Klemmschutz an Türen verhindert gequetschte Finger.",
        amazonText: "👉 Diese weichen Schaumstoff-Türstopper schieben wir einfach oben auf das Türblatt →",
        amazonLink: "https://www.amazon.de/s?k=tuerstopper+klemmschutz+kinder&tag=ehabc-21"
    },

    // --- OMA & OPA / VERWANDTE ---
    {
        id: "gp_meds",
        condition: (cfg) => cfg.grandparents,
        title: "👴 Oma & Opa: Medikamente & Handtaschen",
        text: "Sind beim Besuch bei Verwandten alle Pillenboxen, Herz-/Blutdrucktabletten und Handtaschen außer Reichweite?",
        tip: "Herz- oder Blutdrucktabletten von Großeltern sind für Kleinkinder schon in kleinsten Dosen tödlich!",
        explanation: "Vergiftungen passieren oft dort, wo die Umgebung nicht dauerhaft kindersicher ist. Omas Handtasche auf dem Boden ist eine klassische Gefahrenquelle.",
        amazonText: "👉 Schau dir mal diese abschließbaren Medikamententaschen für Besuche an →",
        amazonLink: "https://www.amazon.de/s?k=medikamententasche+abschliessbar&tag=ehabc-21"
    },

    // --- PFLANZEN & HAUSTIERE ---
    {
        id: "toxic_plants",
        condition: (cfg) => true,
        title: "🪴 Giftpflanzen & Blumenerde",
        text: "Sind giftige Zimmerpflanzen (z. B. Dieffenbachie, Orchideen, Efeu) entfernt und Blumenerde abgedeckt?",
        tip: "Blumenerde lädt zum Ausbuddeln ein; viele Zimmerpflanzen verursachen beim Kauen schwere Verätzungen.",
        explanation: "Frag im Zweifel deinen Floristen. Wenn du unsicher bist, verschenke potenziell giftige Pflanzen lieber.",
        amazonText: "👉 Es gibt diese praktischen Pflanzentopfgitter gegen das Erde-Ausbuddeln →",
        amazonLink: "https://www.amazon.de/s?k=pflanzentopf+abdeckung+kinder&tag=ehabc-21"
    },
    {
        id: "pets_rules",
        condition: (cfg) => cfg.pets && cfg.stage !== "baby",
        title: "🐈 Haustiere, Katzenklo & Futter",
        text: "Sind Katzenklo und Fressnäpfe unzugänglich und bleibt das Kind NIEMALS alleine mit Tieren?",
        tip: "Tiere reagieren in ungewohnten Situationen unvorhersehbar – besonders, wenn sie am Fell gezogen werden.",
        explanation: "Bring deinem Kind früh bei, dass Napf und Schlafplatz absolut tabu sind. Lass Kind und Tier nie unbeaufsichtigt im Raum.",
        amazonText: "👉 Wir nutzen dieses Türgitter mit Katzenklappe – Hund/Katze kommen durch, das Kind nicht →",
        amazonLink: "https://www.amazon.de/s?k=schutzgitter+mit+katzenklappe&tag=ehabc-21"
    },

    // --- DRAUSSEN & WASSER ---
    {
        id: "water_safety",
        condition: (cfg) => cfg.water && cfg.stage !== "baby",
        title: "🌊 Gartenteich, Pool & Regentonne",
        text: "Sind Teiche/Pools komplett eingezäunt und Regentonnen fest verschraubt?",
        tip: "Ertrinken ist leise! Kleinkinder gehen ohne Hilferuf lautlos unter – selbst in flachem Wasser.",
        explanation: "Kleinkinder haben einen schweren Kopf und reflexartige Schockreaktionen. Teiche lückenlos einzäunen oder mit festem Gitter sichern.",
        amazonText: "👉 Dieses reißfeste Teich-Sicherheitsnetz hält absolut zuverlässig →",
        amazonLink: "https://www.amazon.de/s?k=teichnetz+kindersicherung&tag=ehabc-21"
    },
    {
        id: "garage_chem",
        condition: (cfg) => cfg.garage && cfg.stage !== "baby",
        title: "🧰 Garage, Schuppen & Dünger",
        text: "Sind Schuppen und Garage mit Pflanzenschutzmitteln, Schmiermitteln und Werkzeug stets abgeschlossen?",
        tip: "Pflanzengifte und Grillanzünder führen zu schwersten Vergiftungen.",
        explanation: "Garage und Schuppen müssen immer abgeschlossen bleiben. Dünger und Reiniger nie in Getränkeflaschen umfüllen!",
        amazonText: "👉 Ein robustes Vorhängeschloss schützt den Gartenschuppen zuverlässig →",
        amazonLink: "https://www.amazon.de/s?k=vorhaengeschloss+wetterfest&tag=ehabc-21"
    },

    // --- KINDERSITZE & AUTO-SICHERHEIT ---
    {
        id: "child_seat_condition",
        condition: (cfg) => true,
        title: "🚗 Kindersitz: Zustand & Unfallfreiheit",
        text: "Nutzt ihr einen neu gekauften Kindersitz bzw. einen Sitz, dessen Historie ihr zu 100 % kennt?",
        tip: "Kindersitze sollten in der Regel NEU gekauft werden! Bereits kleine Unfälle oder Stürze können unsichtbare Mikrorisse im Material verursachen, die den Schutz im Ernstfall zunichte machen.",
        explanation: "Gebrauchte Sitze von Fremden bergen ein hohes Risiko: Mikrorisse im Kunststoffgefüge sieht man von außen nicht. Nach jedem Unfall (auch bei geringer Geschwindigkeit) muss der Sitz ausgetauscht werden. Achtet zudem darauf, Kinder im Sitz nicht mit dicken Winterjacken anzuschnallen, da der Gurt sonst zu viel Spiel hat.",
        amazonText: "👉 Wir setzen auf Reboarder mit ISOFIX – schau dir mal die aktuellen Testsieger an →",
        amazonLink: "https://www.amazon.de/s?k=reboarder+kindersitz+isofix&tag=ehabc-21"
    },
    {
        id: "child_seat_sos_label",
        condition: (cfg) => true,
        title: "🏷️ Notfall-Karten & Kontaktdaten am Kindersitz",
        text: "Ist der Kindersitz mit euren Kontaktdaten, Vorerkrankungen und dem Namen des Kindes markiert?",
        tip: "Wenn Fahrer oder Fahrerin nach einem Unfall nicht ansprechbar sind, weiß der Rettungsdienst sofort, wie das Kind heißt und wen er benachrichtigen muss!",
        explanation: "Im Notfall zählt jede Sekunde. Eine wasserfeste Notfall-Karte oder ein Aufkleber direkt hinten am Kindersitz liefert den Einsatzkräften lebenswichtige Infos (Name, Alter, Allergien, Notfallkontakte der Großeltern/Eltern), wenn die Eltern selbst nicht auskunftsfähig sind.",
        amazonText: "👉 Diese Notfall-Aufkleber für Kindersitze nutzen wir selbst – direkt beschriftbar & auffällig →",
        amazonLink: "https://www.amazon.de/s?k=notfall+aufkleber+kindersitz&tag=ehabc-21"
    }
];

// Englische Übersetzungen der riskQuestions-Texte, überlagern per rq()-Helfer
// das deutsche Original bei aktiver englischer Sprache (siehe generateRiskCheck/
// evaluateRiskCheck) - condition()/id/amazonLink bleiben unverändert.
const RISK_QUESTIONS_EN = {
    hallway_doors: {
        title: "🚪 Front door & access to the street secured",
        text: "Is the front door always locked or secured with a chain/latch, and the garden gate out of reach?",
        tip: "Stops your child from wandering onto the street unnoticed, or strangers walking in unnoticed.",
        explanation: "As soon as children learn to walk, they pull on door handles. A safety latch or carabiner on the garden gate makes sure little ones can't run onto the street unnoticed.",
        amazonText: "👉 Take a look at these simple door knob locks - worked great for us →"
    },
    tripping_hazards: {
        title: "👟 Trip hazards in the hallway & walkways",
        text: "Are loose door mats, rugs, or decorative items cleared from the paths you walk every day?",
        tip: "As long as you're carrying your baby, any slip is a direct danger to you both.",
        explanation: "While the child is still regularly carried, small trip hazards can quickly lead to serious falls. Store loose rugs away or secure them with anti-slip pads.",
        amazonText: "👉 I use these non-slip rug pads at home - holds rock solid →"
    },
    cooktop_guard: {
        title: "🍳 Stove guard & oven lock",
        text: "Is a stove guard fitted and is the oven door lock secured?",
        tip: "Stoves and pots are a leading cause of severe scalds in toddlers.",
        explanation: "When pulling themselves up, children reach for pot handles or turn on the stove. A stove guard reliably blocks access.",
        amazonText: "👉 We used a stove guard like this that needs no drilling - a real lifesaver →"
    },
    high_chair: {
        title: "🪑 High chair safety & harness",
        text: "Is your child always buckled into the high chair, and does the chair stand tip-proof?",
        tip: "Children push off with their feet against the table and tip over backwards, chair and all.",
        explanation: "Falls from a high chair are among the most common causes of head injuries at age 1-2. Always fasten the crotch strap in the high chair!",
        amazonText: "👉 Take a look at this universal 5-point harness for high chairs →"
    },
    fridge_alcohol: {
        title: "🍾 Alcohol & fridge secured",
        text: "Are alcoholic drinks stored up high, and is the fridge protected against being opened by accident?",
        tip: "Even a few sips of strong alcohol can cause severe poisoning and low blood sugar in toddlers.",
        explanation: "Children mistake colourful bottles or mixed drinks for juice. Alcohol needs to be locked away out of reach.",
        amazonText: "👉 These discreet fridge locks work great and prevent frustration →"
    },
    bath_mats: {
        title: "🧼 Anti-slip mat in the bath & shower",
        text: "Are there non-slip rubber mats in the bathtub and shower?",
        tip: "Prevents nasty cuts to the back of the head during bath time fun.",
        explanation: "Wet tiles and acrylic tubs get slippery as glass. A simple anti-slip mat immediately gives little feet grip while standing.",
        amazonText: "👉 My kids loved these cute anti-slip stickers for the tub →"
    },
    toilet_chem: {
        title: "🚽 Toilet rim blocks & cleaning products",
        text: "Have toilet rim blocks/limescale removers been removed, or the toilet lid secured?",
        tip: "Toilet rim blocks contain toxic chemicals that toddlers immediately test with their mouths.",
        explanation: "The colourful blocks in the toilet fascinate children. Skip these hanging blocks entirely during the toddler phase.",
        amazonText: "👉 If you want to secure the toilet lid: these click locks are brilliant →"
    },
    sockets: {
        title: "🔌 Low-level power sockets",
        text: "Are all reachable power sockets fitted with rotating or screw-in safety covers?",
        tip: "Power sockets act like magnets. Child safety covers prevent life-threatening electric shocks.",
        explanation: "As soon as children start crawling, they explore holes near the floor. Unsecured sockets are one of the biggest hazards in the home.",
        amazonText: "👉 I fitted this 20-pack of twist-lock socket covers straight away - fits perfectly →"
    },
    furniture_anchors: {
        title: "🧱 Shelves & cabinets anchored to the wall",
        text: "Are freestanding cabinets, shelves, and dressers securely anchored to the wall in the upper third?",
        tip: "Climbing or pulling out drawers shifts the centre of gravity - the piece of furniture tips over!",
        explanation: "Tipping furniture causes the most severe head and chest injuries. Always anchor shelves firmly to the wall.",
        amazonText: "👉 Take a look at these invisible furniture anti-tip anchors - easy to install →"
    },
    fireplace_guard: {
        title: "🔥 Fireplace & fire-starting materials",
        text: "Is the fireplace fenced off with a guard, and are lighters completely out of reach?",
        tip: "Fireplace glass gets extremely hot - touching it immediately causes third-degree burns.",
        explanation: "Besides the burn risk from the glass, matches and firelighters are toxic and a fire hazard.",
        amazonText: "👉 We use a fireplace guard with a door like this during heating season - very sturdy →"
    },
    baby_sids: {
        title: "🛏️ Safe sleep environment (SIDS protection)",
        text: "Does your baby sleep in a sleep sack on a firm mattress - without pillows, bumpers, furs, or soft toys?",
        tip: "Prevents overheating and airway blockage in the crib.",
        explanation: "No blankets or pillows in the first year of life! Babies regulate their temperature through their head and must not overheat.",
        amazonText: "👉 We always used breathable baby sleep sacks like this - absolutely great →"
    },
    cords_blind: {
        title: "🧵 Blind & curtain cords",
        text: "Are blind, curtain, or cord pulls wound up high out of reach?",
        tip: "Strangulation risk! Children can quickly get tangled in dangling loops while playing.",
        explanation: "Long cords at a child's height are an underestimated danger. Wind them onto a cord winder or shorten them.",
        amazonText: "👉 These small cord winders for windows make cords safe right away →"
    },
    doors_windows: {
        title: "🚪 Windows, doors & edges",
        text: "Are window handles lockable, door stoppers fitted, and table corners padded?",
        tip: "Prevents falls from windows, trapped fingers, and cuts to the head.",
        explanation: "Swap window handles at the hardware store for lockable ones. Finger-pinch guards on doors prevent squashed fingers.",
        amazonText: "👉 We simply slide these soft foam door stoppers onto the top of the door →"
    },
    gp_meds: {
        title: "👴 Grandparents: medication & handbags",
        text: "When visiting relatives, are all pill boxes, heart/blood pressure medication, and handbags out of reach?",
        tip: "Heart or blood pressure pills belonging to grandparents can be fatal to toddlers in the smallest doses!",
        explanation: "Poisonings often happen where the environment isn't permanently childproofed. Grandma's handbag on the floor is a classic hazard.",
        amazonText: "👉 Take a look at these lockable medication bags for visits →"
    },
    toxic_plants: {
        title: "🪴 Toxic plants & potting soil",
        text: "Have toxic houseplants (e.g. dieffenbachia, orchids, ivy) been removed and is potting soil covered?",
        tip: "Potting soil invites digging; many houseplants cause severe chemical burns when chewed.",
        explanation: "When in doubt, ask your florist. If you're unsure, it's better to give away potentially toxic plants.",
        amazonText: "👉 There are handy plant pot covers to stop soil from being dug out →"
    },
    pets_rules: {
        title: "🐈 Pets, litter tray & food",
        text: "Are the litter tray and food bowls out of reach, and is your child NEVER left alone with animals?",
        tip: "Animals react unpredictably in unfamiliar situations - especially when their fur gets pulled.",
        explanation: "Teach your child early that the bowl and sleeping spot are strictly off-limits. Never leave child and animal unsupervised in a room.",
        amazonText: "👉 We use this stair gate with a cat flap - the dog/cat can get through, the child can't →"
    },
    water_safety: {
        title: "🌊 Garden pond, pool & rain barrel",
        text: "Are ponds/pools completely fenced off and rain barrels firmly screwed shut?",
        tip: "Drowning is silent! Toddlers go under without a sound, without calling for help - even in shallow water.",
        explanation: "Toddlers have a heavy head and reflexive shock reactions. Fence ponds off completely or secure them with a sturdy grate.",
        amazonText: "👉 This tear-resistant pond safety net holds up completely reliably →"
    },
    garage_chem: {
        title: "🧰 Garage, shed & fertiliser",
        text: "Are the shed and garage always locked when they contain pesticides, lubricants, and tools?",
        tip: "Plant poisons and firelighters cause the most severe poisonings.",
        explanation: "The garage and shed must always stay locked. Never decant fertiliser or cleaning products into drink bottles!",
        amazonText: "👉 A sturdy padlock reliably protects the garden shed →"
    },
    child_seat_condition: {
        title: "🚗 Car seat: condition & accident history",
        text: "Do you use a newly bought car seat, or one whose full history you know 100%?",
        tip: "Car seats should generally be bought NEW! Even minor accidents or falls can cause invisible micro-cracks in the material that destroy its protection in a real crash.",
        explanation: "Used seats from strangers carry a high risk: micro-cracks in the plastic structure can't be seen from outside. After any accident (even at low speed), the seat must be replaced. Also make sure not to strap children into the seat wearing thick winter coats, since the harness would then have too much slack.",
        amazonText: "👉 We rely on rear-facing seats with ISOFIX - check out the current test winners →"
    },
    child_seat_sos_label: {
        title: "🏷️ Emergency cards & contact details on the car seat",
        text: "Is the car seat labelled with your contact details, pre-existing conditions, and your child's name?",
        tip: "If the driver is unresponsive after an accident, the ambulance crew instantly knows the child's name and who to notify!",
        explanation: "In an emergency, every second counts. A waterproof emergency card or sticker right on the back of the car seat gives responders vital info (name, age, allergies, emergency contacts for grandparents/parents) when the parents can't provide it themselves.",
        amazonText: "👉 We use these emergency stickers for car seats ourselves - directly writable & eye-catching →"
    }
};

// Ukrainische Übersetzungen der riskQuestions-Texte, überlagern per rq()-Helfer
// das deutsche Original bei aktiver ukrainischer Sprache - condition()/id/
// amazonLink bleiben unverändert.
const RISK_QUESTIONS_UK = {
    hallway_doors: {
        title: "🚪 Вхідні двері та доступ до вулиці захищені",
        text: "Вхідні двері завжди замкнені або зафіксовані ланцюжком/засувкою, а хвіртка недоступна для дитини?",
        tip: "Запобігає тому, щоб дитина непомітно вийшла на вулицю, або щоб сторонні непомітно зайшли в дім.",
        explanation: "Щойно діти навчаються ходити, вони тягнуться до дверних ручок. Запобіжна засувка або карабін на хвіртці гарантують, що малюк не вибіжить на вулицю непомітно.",
        amazonText: "👉 Погляньте на ці прості замки на дверну ручку - у нас чудово спрацювали →"
    },
    tripping_hazards: {
        title: "👟 Небезпека спіткнутися в коридорі та на шляхах пересування",
        text: "Чи прибрані вільні килимки, доріжки або декоративні предмети з місць, якими ви щодня ходите?",
        tip: "Поки ви носите дитину на руках, будь-яке ваше падіння - це пряма небезпека для вас обох.",
        explanation: "Поки дитину регулярно носять на руках, навіть невеликі перешкоди можуть швидко призвести до серйозного падіння. Приберіть вільні килимки або закріпіть їх протиковзними накладками.",
        amazonText: "👉 Я вдома користуюся такими протиковзними підкладками для килимів - тримають дуже надійно →"
    },
    cooktop_guard: {
        title: "🍳 Захисні ґрати на плиту та замок духовки",
        text: "Чи встановлені захисні ґрати на плиту і чи замкнені дверцята духовки?",
        tip: "Плита та каструлі - одна з головних причин важких опіків окропом у малюків.",
        explanation: "Підтягуючись, діти хапаються за ручки каструль або вмикають плиту. Захисні ґрати надійно блокують доступ.",
        amazonText: "👉 Ми користувалися такими захисними ґратами без свердління - справжня знахідка →"
    },
    high_chair: {
        title: "🪑 Безпека та ремені стільчика для годування",
        text: "Чи завжди дитина пристебнута в стільчику для годування, і чи стійкий стілець проти перекидання?",
        tip: "Дитина відштовхується ніжками від столу і може перекинутися назад разом зі стільцем.",
        explanation: "Падіння зі стільчика для годування - одна з найчастіших причин травм голови у віці 1-2 років. Завжди застібайте ремінь між ніжками у стільчику!",
        amazonText: "👉 Погляньте на цей універсальний 5-точковий ремінь безпеки для дитячих стільчиків →"
    },
    fridge_alcohol: {
        title: "🍾 Алкоголь та холодильник під захистом",
        text: "Чи стоять алкогольні напої високо, і чи захищений холодильник від випадкового відкриття?",
        tip: "Навіть кілька ковтків міцного алкоголю можуть спричинити важке отруєння та різке зниження цукру в крові у малюків.",
        explanation: "Діти плутають яскраві пляшки або коктейлі із соком. Алкоголь має зберігатися замкненим і недоступним.",
        amazonText: "👉 Ці непомітні замки на холодильник чудово працюють і запобігають зайвим сваркам →"
    },
    bath_mats: {
        title: "🧼 Протиковзний килимок у ванні та душі",
        text: "Чи лежать у ванні та душі протиковзні гумові килимки?",
        tip: "Запобігає неприємним розсіченням потилиці під час купання.",
        explanation: "Мокра плитка й акрилові ванни стають слизькими, як скло. Простий протиковзний килимок одразу дає маленьким ніжкам опору під час стояння.",
        amazonText: "👉 Моїм дітям дуже подобалися ці милі протиковзні наклейки для ванни →"
    },
    toilet_chem: {
        title: "🚽 Ароматизатори для унітаза та засоби для чищення",
        text: "Чи прибрані ароматизатори/засоби від вапняного нальоту з унітазу, або чи захищена кришка унітазу?",
        tip: "Ароматизатори для унітазу містять токсичні хімічні речовини, які малюк одразу може спробувати на смак.",
        explanation: "Яскраві таблетки в унітазі приваблюють дітей. У період раннього дитинства краще повністю відмовитися від таких підвісних засобів.",
        amazonText: "👉 Якщо хочете захистити кришку унітазу: ці клацаючі замки чудово справляються →"
    },
    sockets: {
        title: "🔌 Розетки на рівні підлоги",
        text: "Чи всі доступні розетки обладнані обертовими або гвинтовими заглушками безпеки?",
        tip: "Розетки притягують дітей, наче магніт. Захисні заглушки запобігають небезпечному для життя ураженню струмом.",
        explanation: "Щойно дитина починає повзати, вона досліджує отвори біля підлоги. Незахищені розетки - одна з найбільших небезпек у домі.",
        amazonText: "👉 Я одразу встановив(-ла) набір із 20 обертових заглушок для розеток - сидять ідеально →"
    },
    furniture_anchors: {
        title: "🧱 Полиці та шафи закріплені до стіни",
        text: "Чи закріплені окремо стоячі шафи, полиці та комоди у верхній третині надійно до стіни?",
        tip: "Під час лазіння або висування шухляд центр ваги зміщується - меблі можуть перекинутися!",
        explanation: "Меблі, що перекидаються, спричиняють найважчі травми черепа та грудної клітки. Завжди міцно кріпіть полиці до стіни дюбелями.",
        amazonText: "👉 Погляньте на ці непомітні кріплення проти перекидання меблів - легко встановити →"
    },
    fireplace_guard: {
        title: "🔥 Камін та засоби для розпалювання",
        text: "Чи огороджений камін захисними ґратами, і чи повністю недоступні запальнички?",
        tip: "Скло каміна нагрівається до дуже високих температур - дотик одразу спричиняє опіки третього ступеня.",
        explanation: "Окрім небезпеки опіку від скла, сірники та засоби для розпалювання токсичні та пожежонебезпечні.",
        amazonText: "👉 Ми користуємося таким захисним екраном із дверцятами протягом опалювального сезону - дуже надійний →"
    },
    baby_sids: {
        title: "🛏️ Безпечне середовище для сну (профілактика СРДС)",
        text: "Чи спить ваша дитина у спальному мішку на твердому матраці - без подушок, бортиків, хутра чи м'яких іграшок?",
        tip: "Запобігає перегріванню та перекриттю дихальних шляхів у ліжечку.",
        explanation: "Жодних ковдр чи подушок протягом першого року життя! Малюки регулюють температуру тіла через голову і не повинні перегріватися.",
        amazonText: "👉 Ми завжди користувалися такими дихаючими дитячими спальними мішками - справді чудові →"
    },
    cords_blind: {
        title: "🧵 Шнури жалюзі та штор",
        text: "Чи намотані шнури від жалюзі, штор або кордів високо й недоступно для дитини?",
        tip: "Небезпека удушення! Діти під час гри можуть швидко заплутатися у звисаючих петлях.",
        explanation: "Довгі шнури на рівні дитини - недооцінена небезпека. Намотайте їх на спеціальний намотувач або вкоротіть.",
        amazonText: "👉 Ці невеликі намотувачі для віконних шнурів одразу роблять їх безпечними →"
    },
    doors_windows: {
        title: "🚪 Вікна, двері та гострі кути",
        text: "Чи можна замкнути віконні ручки, чи встановлені обмежувачі на дверях, і чи захищені кути столу?",
        tip: "Запобігає падінню з вікна, защемленню пальців та розсіченням голови.",
        explanation: "Замініть віконні ручки в господарському магазині на ті, що замикаються. Захист від защемлення на дверях запобігає травмам пальців.",
        amazonText: "👉 Ми просто надягаємо такі м'які поролонові обмежувачі зверху на дверне полотно →"
    },
    gp_meds: {
        title: "👴 У бабусі та дідуся: ліки та сумочки",
        text: "Чи всі таблетки, ліки від серця/тиску та сумочки недоступні під час візитів до родичів?",
        tip: "Ліки від серця чи тиску бабусі й дідуся навіть у найменшій дозі можуть бути смертельними для малюка!",
        explanation: "Отруєння часто трапляються там, де середовище не є постійно безпечним для дітей. Сумочка бабусі на підлозі - класичне джерело небезпеки.",
        amazonText: "👉 Погляньте на ці сумки для ліків, що замикаються, для візитів у гості →"
    },
    toxic_plants: {
        title: "🪴 Отруйні рослини та ґрунт у горщиках",
        text: "Чи прибрані отруйні кімнатні рослини (наприклад, диффенбахія, орхідеї, плющ), і чи прикритий ґрунт у горщиках?",
        tip: "Ґрунт у горщику приваблює дитину копати в ньому; багато кімнатних рослин при жуванні спричиняють важкі хімічні опіки.",
        explanation: "У разі сумніву запитайте у флориста. Якщо не впевнені - краще віддайте потенційно отруйні рослини комусь іншому.",
        amazonText: "👉 Існують зручні захисні решітки для горщиків, які не дають викопувати землю →"
    },
    pets_rules: {
        title: "🐈 Домашні тварини, лоток та корм",
        text: "Чи недоступні лоток і миски з кормом, і чи НІКОЛИ дитина не залишається наодинці з твариною?",
        tip: "Тварини можуть непередбачувано реагувати в незвичних ситуаціях - особливо якщо їх тягнуть за шерсть.",
        explanation: "Навчіть дитину змалку, що миска і місце для сну тварини - абсолютне табу. Ніколи не залишайте дитину й тварину без нагляду в одній кімнаті.",
        amazonText: "👉 Ми користуємося цими воротами з дверцятами для кота - собака/кіт проходять, дитина - ні →"
    },
    water_safety: {
        title: "🌊 Ставок у саду, басейн та бочка для дощової води",
        text: "Чи повністю огороджені ставки/басейни, і чи міцно закручені бочки для дощової води?",
        tip: "Утоплення відбувається тихо! Малюк може піти під воду без жодного звуку та крику про допомогу - навіть на мілководді.",
        explanation: "У малюків важка голова та рефлекторна реакція на шок. Огороджуйте ставки повністю або захищайте їх міцною решіткою.",
        amazonText: "👉 Ця міцна захисна сітка для ставка тримає дуже надійно →"
    },
    garage_chem: {
        title: "🧰 Гараж, сарай та добрива",
        text: "Чи завжди замкнені сарай і гараж, якщо там зберігаються засоби захисту рослин, мастила та інструменти?",
        tip: "Отрути для рослин та засоби для розпалювання спричиняють найважчі отруєння.",
        explanation: "Гараж і сарай мають завжди залишатися замкненими. Ніколи не переливайте добрива чи засоби для чищення у пляшки з-під напоїв!",
        amazonText: "👉 Міцний навісний замок надійно захищає садовий сарай →"
    },
    child_seat_condition: {
        title: "🚗 Дитяче автокрісло: стан та історія ДТП",
        text: "Чи користуєтеся ви новим автокріслом, або таким, повну історію якого знаєте на 100%?",
        tip: "Автокрісла зазвичай слід купувати НОВИМИ! Навіть незначна аварія чи падіння можуть спричинити непомітні мікротріщини в матеріалі, які зведуть нанівець захист під час реальної аварії.",
        explanation: "Вживані крісла від незнайомих людей несуть високий ризик: мікротріщини в пластиковій конструкції неможливо побачити ззовні. Після будь-якої аварії (навіть на низькій швидкості) крісло потрібно замінити. Також слідкуйте, щоб не пристібати дитину в кріслі в товстому зимовому одязі - ремінь тоді матиме занадто великий люфт.",
        amazonText: "👉 Ми обираємо крісла проти напрямку руху з ISOFIX - подивіться на актуальних переможців тестів →"
    },
    child_seat_sos_label: {
        title: "🏷️ Картки з екстреними даними та контактами на автокріслі",
        text: "Чи позначене автокрісло вашими контактними даними, наявними захворюваннями та ім'ям дитини?",
        tip: "Якщо водій непритомний після аварії, рятувальники одразу дізнаються ім'я дитини та кого сповістити!",
        explanation: "У невідкладній ситуації важлива кожна секунда. Водостійка картка або наклейка прямо на задній стороні автокрісла дає рятувальникам життєво важливу інформацію (ім'я, вік, алергії, контакти бабусь/дідусів чи батьків для екстрених випадків), якщо самі батьки не можуть надати цю інформацію.",
        amazonText: "👉 Ми самі користуємося такими наклейками для екстрених випадків на автокрісла - можна одразу підписати, помітні →"
    }
};

// =========================================================
// GENERIEREN DER FRAGEN FÜR DEN USER
// =========================================================

let activeQuestions = [];

// Sprach-Schlüssel -> Übersetzungs-Dictionary für die riskQuestions (siehe rq()
// unten). Neue Sprachen können hier einfach ergänzt werden.
const RISK_QUESTIONS_BY_LANG = {
    en: RISK_QUESTIONS_EN,
    uk: RISK_QUESTIONS_UK
};

// Liefert das übersetzte Feld einer riskQuestions-Frage (Titel, Text, Tipp,
// Erklärung, Amazon-Text), sofern eine Übersetzung für die aktive Sprache
// hinterlegt ist - sonst Fallback auf das deutsche Original.
function rq(q, field) {
    const dict = RISK_QUESTIONS_BY_LANG[currentLang];
    if (dict && dict[q.id] && dict[q.id][field] !== undefined) {
        return dict[q.id][field];
    }
    return q[field];
}

function generateRiskCheck() {
    const config = {
        stage: document.querySelector('input[name="dev_stage"]:checked').value,
        grandparents: document.getElementById('has-grandparents').checked,
        stairs: document.getElementById('has-stairs').checked,
        fireplace: document.getElementById('has-fireplace').checked,
        pets: document.getElementById('has-pets').checked,
        water: document.getElementById('has-water').checked,
        garage: document.getElementById('has-garage').checked
    };

    activeQuestions = riskQuestions.filter(q => q.condition(config));

    const container = document.getElementById('questions-container');
    container.innerHTML = "";

    activeQuestions.forEach((q, index) => {
        let explanationHtml = "";
        if (q.explanation) {
            explanationHtml = `
                <div style="margin-top: 12px; padding-top: 10px; border-top: 1px dashed #cbd5e1;">
                    <button onclick="const el = document.getElementById('exp_${index}'); el.style.display = el.style.display === 'none' ? 'block' : 'none';" style="background: none; border: none; color: #2980b9; font-weight: bold; font-size: 14px; cursor: pointer; padding: 0; display: flex; align-items: center; gap: 5px;">
                        ${t('riskWhyImportant')}
                    </button>
                    <div id="exp_${index}" style="display: none; margin-top: 10px; padding: 12px; background: #f8fafc; border-left: 4px solid #3498db; border-radius: 4px; font-size: 13px; color: #475569; line-height: 1.5;">
                        ${rq(q, 'explanation')}
                    </div>
                </div>
            `;
        }

        container.innerHTML += `
            <div style="background: #ffffff; padding: 15px; border-radius: 10px; margin-bottom: 12px; border-left: 5px solid #27ae60; box-shadow: 0 2px 5px rgba(0,0,0,0.05); border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0;">
                <strong style="color: #2c3e50; font-size: 16px;">${rq(q, 'title')}</strong>
                <p style="margin: 8px 0 12px 0; font-size: 14px; color: #34495e;">${rq(q, 'text')}</p>
                <div style="display: flex; gap: 20px; color: #2c3e50; font-weight: bold;">
                    <label style="cursor: pointer;"><input type="radio" name="q_${index}" value="yes" checked> ${t('riskYesLabel')}</label>
                    <label style="cursor: pointer;"><input type="radio" name="q_${index}" value="no"> ${t('riskNoLabel')}</label>
                </div>
                ${explanationHtml}
            </div>
        `;
    });

    document.getElementById('quiz-step-1').classList.add('screen-hidden');
    document.getElementById('quiz-step-2').classList.add('screen-hidden');

    document.getElementById('quiz-step-3').classList.remove('screen-hidden');
    document.getElementById('quiz-step-3').classList.add('screen-active');
    window.scrollTo(0, 0);
}

// =========================================================
// AUSWERTUNG, BERICHT & PRINT/PDF-BUTTON
// =========================================================

function evaluateRiskCheck() {
    let yesCount = 0;
    const recommendations = [];

    activeQuestions.forEach((q, index) => {
        const answer = document.querySelector(`input[name="q_${index}"]:checked`).value;
        if (answer === 'yes') {
            yesCount++;
        } else {
            recommendations.push(q);
        }
    });

    const score = Math.round((yesCount / activeQuestions.length) * 100);

    document.getElementById('quiz-step-3').classList.add('screen-hidden');
    document.getElementById('quiz-step-3').classList.remove('screen-active');

    const resultsScreen = document.getElementById('quiz-results');
    resultsScreen.classList.remove('screen-hidden');
    resultsScreen.classList.add('screen-active');
    window.scrollTo(0, 0);

    const scoreDisplay = document.getElementById('score-display');
    scoreDisplay.innerHTML = t('riskScoreLabel').replace('{score}', score);
    scoreDisplay.style.color = score >= 80 ? '#27ae60' : (score >= 50 ? '#f39c12' : '#c0392b');

    const recContainer = document.getElementById('recommendations-container');
    recContainer.innerHTML = "";

    // 1. Pädagogische Einleitung
    recContainer.innerHTML += t('riskIntroResultHtml');

    // 2. Empfehlungen rendern
    if (recommendations.length === 0) {
        recContainer.innerHTML += `<p style='color: #27ae60; font-weight: bold; text-align: center; font-size: 16px;'>${t('riskNoIssues')}</p>`;
    } else {
        recContainer.innerHTML += `<h3 style='color: #c0392b; margin-top: 15px; margin-bottom: 15px;'>${t('riskHandlungsbedarf')}</h3>`;
        recommendations.forEach(r => {
            let amazonBtnHtml = "";
            if (r.amazonLink && r.amazonText) {
                amazonBtnHtml = `
                    <a href="${r.amazonLink}" target="_blank" style="display: block; margin-top: 10px; background-color: #ff9900; color: #111111 !important; text-decoration: none; padding: 10px 15px; border-radius: 6px; font-weight: bold; font-size: 13px; text-align: center; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                        ${rq(r, 'amazonText')}
                    </a>
                `;
            }

            recContainer.innerHTML += `
                <div style="background: #ffffff; padding: 15px; border-radius: 10px; margin-bottom: 15px; border-left: 5px solid #e74c3c; border: 1px solid #cbd5e1; border-left-width: 5px; color: #2c3e50;">
                    <strong style="font-size: 16px; color: #1e293b;">${rq(r, 'title')}</strong>
                    <p style="margin: 6px 0 8px 0; font-size: 14px; color: #475569;">${rq(r, 'text')}</p>
                    <div style="background: #fef2f2; padding: 8px 12px; border-radius: 6px; font-size: 13px; color: #991b1b; margin-bottom: 8px;">
                        💡 <em>${t('riskWhyImportantLabel')}</em> ${rq(r, 'explanation') || rq(r, 'tip')}
                    </div>
                    ${amazonBtnHtml}
                </div>
            `;
        });
    }

    // 3. Print / PDF Button am Ende
    recContainer.innerHTML += `
        <button onclick="window.print()" style="margin-top: 20px; background: #27ae60; color: white; border: none; padding: 14px 20px; border-radius: 25px; width: 100%; font-size: 16px; font-weight: bold; cursor: pointer; box-shadow: 0 4px 6px rgba(0,0,0,0.1); display: flex; align-items: center; justify-content: center; gap: 8px;">
            ${t('riskPrintBtn')}
        </button>
    `;
}

function resetRiskCheck() {
    document.getElementById('quiz-results').classList.add('screen-hidden');
    document.getElementById('quiz-results').classList.remove('screen-active');

    document.getElementById('quiz-step-1').classList.remove('screen-hidden');
    document.getElementById('quiz-step-1').classList.add('screen-active');

    document.getElementById('quiz-step-2').classList.remove('screen-hidden');
    document.getElementById('quiz-step-2').classList.add('screen-active');
    window.scrollTo(0, 0);
}

// =========================================================
// WISSENS-QUIZ ("Teste dein Wissen" / "Quiz rund ums Kind")
// Kahoot-artiges Multiple-Choice/Wahr-Falsch-Quiz.
// Alle Fragen basieren auf den Inhalten der Baby-&-Kind-Themen
// dieser App. WICHTIG: Bitte fachlich von Johannes gegenprüfen,
// bevor das Quiz live geht (automatisch generierter Erstentwurf).
// Namenskonvention "wq" (Wissens-Quiz), um Kollisionen mit dem
// bestehenden "Notfall oder nicht?"-Check (IDs "quiz-*") zu vermeiden.
// =========================================================

const WQ_ROUND_SIZE = 10;
const WQ_TIME_LIMIT_SEC = 20;

const wqQuestions = [
    // --- Reanimation ---
    { type: 'mc', topic: 'Reanimation', q: 'Ihr findet ein Kind, das nicht reagiert und nicht normal atmet. Was ist der allererste Schritt?', options: ['Kind sofort auf einen harten Untergrund legen', 'Erst den Notruf wählen', 'Kind hochheben und schütteln', 'Auf die Seite drehen und abwarten'], correct: 0, explain: 'Zuerst auf einen harten Boden legen – nur so wirkt die Herzdruckmassage richtig.' },
    { type: 'tf', topic: 'Reanimation', q: 'Bei einem Baby unter 1 Jahr wird der Kopf bei der Reanimation stark überstreckt, genau wie bei einem Erwachsenen.', correct: false, explain: 'Beim Baby bleibt der Kopf in Neutralposition. Erst ab 1 Jahr wird er vorsichtig überstreckt.' },
    { type: 'mc', topic: 'Reanimation', q: 'Wie lautet das Verhältnis von Herzdruckmassage zu Beatmung bei der Kinder-Reanimation (nach den 5 initialen Beatmungen)?', options: ['15 : 2', '30 : 2', '5 : 1', '10 : 2'], correct: 1, explain: 'Nach 5 initialen Beatmungen wird im Wechsel 30 Mal gedrückt und 2 Mal beatmet.' },
    { type: 'tf', topic: 'Reanimation', q: 'Bei der Reanimation eines Kindes sollte man zuerst den Notruf wählen, bevor man mit Beatmung und Herzdruckmassage beginnt.', correct: false, explain: 'Erst 5 initiale Beatmungen und 1 Minute reanimieren, danach den Notruf 112 wählen (Lautsprecher an).' },

    // --- Plötzlicher Kindstod ---
    { type: 'mc', topic: 'Plötzlicher Kindstod', q: 'Beim Verdacht auf plötzlichen Kindstod: Wie viele initiale Beatmungen werden zuerst gegeben?', options: ['2', '5', '10', '30'], correct: 1, explain: 'Zuerst 5 initiale Beatmungen über Mund und Nase.' },
    { type: 'tf', topic: 'Plötzlicher Kindstod', q: 'Ist man im Stress, ist ein Verhältnis von 15:2 genauso in Ordnung wie 30:2 – Hauptsache man tut etwas.', correct: true, explain: 'Genau richtig – wichtig ist, dass überhaupt reanimiert wird.' },

    // --- Fieberkrampf ---
    { type: 'mc', topic: 'Fieberkrampf', q: 'Ein Kind hat einen Fieberkrampf. Was solltest du NICHT tun?', options: ['Harte Gegenstände wegräumen', 'Kopf weich polstern', 'Einen Löffel oder Beißring in den Mund stecken', 'Nach dem Krampf in die stabile Seitenlage bringen'], correct: 2, explain: 'Niemals etwas in den Mund stecken – Erstickungsgefahr! Auch den Mund nicht gewaltsam öffnen.' },
    { type: 'tf', topic: 'Fieberkrampf', q: 'Bei jedem Fieberkrampf muss man sofort den Notruf 112 wählen, egal wie kurz er war.', correct: false, explain: 'Notruf ist z. B. Pflicht beim ersten Fieberkrampf im Leben des Kindes, wenn er länger als 5 Minuten dauert, oder das Kind danach nicht richtig zu sich kommt.' },
    { type: 'mc', topic: 'Fieberkrampf', q: 'Wohin bringt man das Kind nach einem Fieberkrampf, sobald das Zucken aufgehört hat?', options: ['Rückenlage mit erhöhten Beinen', 'Stabile Seitenlage', 'Bauchlage ohne Kopfstütze', 'Aufrecht hinsetzen'], correct: 1, explain: 'Stabile Seitenlage, damit Speichel abfließen kann und die Atemwege frei bleiben.' },

    // --- Insektenstich im Mund ---
    { type: 'tf', topic: 'Insektenstich', q: 'Ein Insektenstich im Mund oder Rachen ist bei Kindern grundsätzlich harmlos und braucht keinen Notruf.', correct: false, explain: 'Ein Stich im Mund/Rachen/Hals ist IMMER ein Fall für den Notruf 112 – die Atemwege können zuschwellen.' },
    { type: 'mc', topic: 'Insektenstich', q: 'Was hilft bei einem Stich im Mund, die Schwellung zu bremsen?', options: ['Warmes Wasser trinken', 'Eiswürfel lutschen bzw. eiskaltes Wasser', 'Flach hinlegen', 'Den Mund weit offenhalten'], correct: 1, explain: 'Kühlen von innen (Eiswürfel/eiskaltes Wasser) und außen bremst die Schwellung.' },
    { type: 'tf', topic: 'Insektenstich', q: 'Bei einem Insektenstich im Mund sollte man das Kind unbedingt aufrecht hinsetzen.', correct: true, explain: 'Aufrecht sitzen erleichtert das Atmen bei zuschwellenden Atemwegen.' },

    // --- Insektenstich allgemein ---
    { type: 'mc', topic: 'Insektenstich allgemein', q: 'Ab wann sollte man bei einem "normalen" Insektenstich (nicht im Mund) den Notruf wählen?', options: ['Nie', 'Nur bei Schmerzen', 'Bei Atemnot, pfeifender Atmung oder Ausschlag am ganzen Körper', 'Nur wenn der Stachel sichtbar ist'], correct: 2, explain: 'Atemnot, pfeifende Atmung, Heiserkeit oder Ausschlag am ganzen Körper sind Alarmzeichen für den Notruf 112.' },

    // --- Knopfzellen/Magnete ---
    { type: 'mc', topic: 'Knopfzellen', q: 'Ein Kind (über 1 Jahr) hat vor Kurzem vermutlich eine Knopfzellenbatterie verschluckt. Was ist die richtige Erste Hilfe?', options: ['Erbrechen auslösen', 'Nichts essen/trinken lassen und abwarten', '1–2 Teelöffel flüssigen Honig geben und in die Klinik fahren', 'Abwarten, ob Symptome auftreten'], correct: 2, explain: 'Honig legt einen Schutzfilm um die Batterie und verlangsamt die Reaktion – trotzdem sofort in die Klinik!' },
    { type: 'tf', topic: 'Knopfzellen', q: 'Erbrechen auslösen hilft dabei, eine verschluckte Batterie schneller loszuwerden.', correct: false, explain: 'Erbrechen ist verboten – die Magensäure würde beim Rückfluss die Speiseröhre zusätzlich verätzen.' },
    { type: 'tf', topic: 'Magnete', q: 'Hat ein Kind zwei Magnete (oder einen Magneten plus ein Metallteil) verschluckt, ist das ein akuter OP-Notfall.', correct: true, explain: 'Die Magnete können sich im Darm gegenseitig anziehen und die Darmwand durchlöchern.' },

    // --- Verbrennung ---
    { type: 'tf', topic: 'Verbrennung', q: 'Man sollte eine Verbrennung mit Eiswasser kühlen, das kühlt am schnellsten.', correct: false, explain: 'Niemals Eiswasser oder Kühlakkus – nur handwarmes Wasser mit ca. 15–20°C.' },
    { type: 'mc', topic: 'Verbrennung', q: 'Was ist bei einer Brandwunde absolut verboten?', options: ['Steril abdecken', 'Hausmittel wie Mehl oder Zahnpasta auftragen', 'Zum Kinderarzt gehen', 'Kleidung ausziehen'], correct: 1, explain: 'Keine Hausmittel wie Mehl, Öl, Zahnpasta oder Puder – die verschlimmern die Wunde nur.' },
    { type: 'tf', topic: 'Verbrennung', q: 'Kleidung, die bereits fest an der verbrannten Haut klebt, sollte man vorsichtig, aber zügig abreißen.', correct: false, explain: 'Festklebende Kleidung auf keinen Fall gewaltsam abreißen!' },

    // --- Pseudokrupp ---
    { type: 'mc', topic: 'Pseudokrupp', q: 'Was hilft bei einem Pseudokrupp-Anfall am schnellsten gegen die Atemnot?', options: ['Warme, trockene Luft', 'Kalte, feuchte Luft (z. B. am offenen Fenster)', 'Das Kind zum Schreien bringen', 'Flach hinlegen'], correct: 1, explain: 'Kalte, feuchte Luft lässt die Schleimhäute im Kehlkopf blitzschnell abschwellen.' },
    { type: 'tf', topic: 'Pseudokrupp', q: 'Bei Pseudokrupp sollte man das Kind beruhigen, weil Weinen oder Schreien die Atemnot verschlimmern kann.', correct: true, explain: 'Durch Schreien schwillt der Kehlkopf durch den Druck noch weiter zu.' },

    // --- Vergiftung ---
    { type: 'tf', topic: 'Vergiftung', q: 'Bei Vergiftungsverdacht darf man dem Kind zur Verdünnung immer Milch zu trinken geben.', correct: false, explain: 'Milch ist bei manchen Giften verboten, da sie die Aufnahme im Darm beschleunigen kann.' },
    { type: 'mc', topic: 'Vergiftung', q: 'Ein Kind hat Spülmittel getrunken. Warum ist Wassertrinken hier besonders gefährlich?', options: ['Ist gar nicht gefährlich', 'Das Mittel schäumt dann im Magen, Schaum kann in die Lunge geraten', 'Wasser verstärkt den Geschmack', 'Wasser löst die Giftstoffe schneller'], correct: 1, explain: 'Das bringt das Mittel im Magen zum Schäumen – der Schaum kann eingeatmet werden (Erstickungsgefahr).' },
    { type: 'mc', topic: 'Vergiftung', q: 'Ist das Kind bei einer Vergiftung bewusstlos oder hat schwere Atemnot, wählt man...', options: ['Den Giftnotruf', 'Sofort den Notruf 112', 'Den Kinderarzt am nächsten Tag', 'Erstmal abwarten'], correct: 1, explain: 'Bei Bewusstlosigkeit oder schwerer Atemnot immer sofort die 112.' },

    // --- Sturz auf den Kopf ---
    { type: 'tf', topic: 'Sturz auf den Kopf', q: 'Auch wenn ein Kind nach einem Sturz auf den Kopf direkt wieder fit wirkt, sollte man es die nächsten 48 Stunden genau beobachten.', correct: true, explain: 'Auffälligkeiten können auch erst mit Verzögerung auftreten – daher 48 Stunden im Blick behalten.' },
    { type: 'mc', topic: 'Sturz auf den Kopf', q: 'Welches Anzeichen spricht NICHT für eine mögliche Gehirnerschütterung nach einem Sturz?', options: ['Kurze Bewusstlosigkeit direkt nach dem Sturz', 'Wiederholtes Erbrechen', 'Normales Spielverhalten ohne Auffälligkeiten', 'Ungleich große Pupillen'], correct: 2, explain: 'Normales, unauffälliges Verhalten spricht gerade NICHT für eine Gehirnerschütterung.' },
    { type: 'tf', topic: 'Sturz auf den Kopf', q: 'Eine Beule nach einem Sturz sollte man mit einem Kühlakku direkt auf der nackten Haut kühlen.', correct: false, explain: 'Kühlakku immer in ein Tuch wickeln, niemals direkt auf die Haut.' },

    // --- Stromunfälle ---
    { type: 'mc', topic: 'Stromunfälle', q: 'Ein Kind hat einen Stromschlag bekommen und klebt noch am Gerät. Was zuerst?', options: ['Kind sofort wegziehen', 'Stromkreis trennen (Stecker ziehen/Sicherung raus)', 'Wasser über das Kind gießen', 'Erst den Notruf wählen'], correct: 1, explain: 'Eigenschutz zuerst! Erst den Stromkreis trennen, sonst gefährdest du dich selbst.' },
    { type: 'tf', topic: 'Stromunfälle', q: 'Auch wenn das Kind nach einem Stromunfall wieder völlig fit wirkt, muss es trotzdem ins Krankenhaus.', correct: true, explain: 'Strom kann noch Stunden später gefährliche Herzrhythmusstörungen auslösen – 24h Überwachung nötig.' },

    // --- Ertrinken ---
    { type: 'mc', topic: 'Ertrinken', q: 'Ein Kind wurde bewusstlos aus dem Wasser gerettet und atmet nicht. Was zuerst?', options: ['Sofort Notruf 112 wählen und warten', '5 initiale Beatmungen, dann 1 Minute reanimieren, danach (wenn allein) Notruf', 'Abwarten, ob es von selbst wieder atmet', 'Kind kräftig schütteln'], correct: 1, explain: 'Erst 5 initiale Beatmungen + 1 Minute Reanimation, dann (wenn du allein bist) den Notruf wählen.' },
    { type: 'tf', topic: 'Ertrinken', q: 'Jedes Kind, das reanimiert wurde oder länger unter Wasser war, muss auch dann in die Klinik, wenn es danach wieder fit wirkt.', correct: true, explain: 'Es drohen verzögerte Lungenprobleme – daher immer ärztlich abklären lassen.' },

    // --- Verschlucken ---
    { type: 'mc', topic: 'Verschlucken', q: 'Ein Kind verschluckt sich, hustet aber noch kräftig. Was tust du?', options: ['Sofort Rückenschläge geben', 'Nur beruhigen und zum Weiterhusten animieren, nicht eingreifen', 'Heimlich-Manöver anwenden', 'Finger in den Mund stecken und suchen'], correct: 1, explain: 'Solange kräftig gehustet wird, ist das der wirksamste Weg, den Fremdkörper selbst zu lösen.' },
    { type: 'tf', topic: 'Verschlucken', q: 'Bei einem Säugling unter 1 Jahr wird beim Verschlucken der Heimlich-Griff (Oberbauchdruckstöße) angewendet.', correct: false, explain: 'Bei Säuglingen NIE der Heimlich-Griff – stattdessen 5 Brustdruckstöße in Rückenlage.' },
    { type: 'mc', topic: 'Verschlucken', q: 'Wie viele Rückenschläge gibt man am Stück, bevor man prüft, ob der Fremdkörper gelöst ist?', options: ['1', 'Bis zu 5', '10', '20'], correct: 1, explain: 'Bis zu 5 kräftige Schläge zwischen die Schulterblätter, dann prüfen.' },

    // --- Allgemeine Basics ---
    { type: 'mc', topic: 'Notruf', q: 'Welche Nummer wählst du bei einem lebensbedrohlichen Notfall in Deutschland?', options: ['110', '112', '116 117', '19222'], correct: 1, explain: 'Die 112 ist der europaweite Notruf für Rettungsdienst und Feuerwehr.' },
    { type: 'mc', topic: 'Notruf', q: 'Wofür ist die Nummer 116 117 gedacht?', options: ['Für akute Lebensgefahr', 'Für den ärztlichen Bereitschaftsdienst außerhalb der Sprechzeiten', 'Für die Polizei', 'Für den Giftnotruf'], correct: 1, explain: '116 117 ist der ärztliche Bereitschaftsdienst für nicht lebensbedrohliche Fälle nachts/am Wochenende.' },
    { type: 'tf', topic: 'Notruf', q: 'Beim Absetzen eines Notrufs sollte man auflegen, sobald man Ort und Notfall genannt hat.', correct: false, explain: 'Immer warten, bis die Leitstelle das Gespräch beendet – es können noch Rückfragen kommen.' },
    { type: 'tf', topic: 'Giftnotruf', q: 'Der Giftnotruf ist deutschlandweit einheitlich über eine einzige Telefonnummer erreichbar.', correct: false, explain: 'Die Giftnotrufzentrale ist je nach Bundesland unterschiedlich – die App zeigt dir automatisch die passende an.' },
    { type: 'tf', topic: 'Verbandkasten', q: 'Ein Verbandkasten im Haushalt sollte regelmäßig auf abgelaufene Inhalte kontrolliert werden.', correct: true, explain: 'Pflaster & Co. verlieren mit der Zeit ihre Wirkung bzw. Sterilität – deshalb regelmäßig checken.' },
    { type: 'mc', topic: 'Stabile Seitenlage', q: 'Für wen ist die stabile Seitenlage grundsätzlich gedacht?', options: ['Bewusstlose Personen, die noch normal atmen', 'Personen mit Herzstillstand', 'Personen bei vollem Bewusstsein', 'Nur für Erwachsene, nie für Kinder'], correct: 0, explain: 'Die stabile Seitenlage ist für Bewusstlose MIT normaler Atmung gedacht.' },
    { type: 'tf', topic: 'Stabile Seitenlage', q: 'Bei einem bewusstlosen Kind, das NICHT normal atmet, bringt man es zuerst in die stabile Seitenlage statt sofort die Herzdruckmassage zu beginnen.', correct: false, explain: 'Ohne normale Atmung sofort mit der Herzdruckmassage beginnen! Die stabile Seitenlage ist nur bei normaler Atmung richtig.' },
    { type: 'mc', topic: 'Allergie-Notfall', q: 'Wann sollte bei einem Kind mit bekannter schwerer Allergie der Adrenalin-Autoinjektor (Pen) angewendet werden?', options: ['Nie ohne Arzt', 'Sofort bei ersten Anzeichen eines schweren allergischen Notfalls', 'Nur wenn die Eltern es erlauben', 'Erst nach Rücksprache mit dem Notruf'], correct: 1, explain: 'Bei ersten Anzeichen eines schweren allergischen Notfalls sofort anwenden – zählt jede Sekunde.' }
];

let wqRound = [];
let wqIndex = 0;
let wqScore = 0;
let wqCorrectCount = 0;
let wqQuestionStartTime = 0;
let wqTimeoutId = null;
let wqFeedbackTimeoutId = null;
let wqCurrentAnswered = false;

function wqShuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// Startet eine neue Quizrunde mit 10 zufälligen Fragen aus dem Pool.
function wqStart() {
    const pool = wqShuffle(wqQuestions).slice(0, WQ_ROUND_SIZE);
    // Bei Multiple-Choice-Fragen die Reihenfolge der Antworten zufällig mischen,
    // damit die richtige Antwort nicht immer an derselben Stelle steht.
    wqRound = pool.map(q => {
        if (q.type !== 'mc') return q;
        const order = wqShuffle(q.options.map((_, i) => i));
        return {
            ...q,
            options: order.map(i => q.options[i]),
            correct: order.indexOf(q.correct)
        };
    });

    wqIndex = 0;
    wqScore = 0;
    wqCorrectCount = 0;

    // Timer/Feedback-Timeouts einer eventuell noch laufenden vorherigen Runde
    // kappen - sonst kann ein spät feuernder alter setTimeout() mitten in der
    // neuen Runde ungefragt die Feedback-Ansicht mit veralteten Werten öffnen.
    clearTimeout(wqTimeoutId);
    clearTimeout(wqFeedbackTimeoutId);
    wqCurrentAnswered = false;

    document.getElementById('wq-results-view').style.display = 'none';
    document.getElementById('wq-feedback-view').style.display = 'none';
    document.getElementById('wq-question-view').style.display = 'block';

    wqRenderQuestion();
}

function wqRenderQuestion() {
    const q = wqRound[wqIndex];
    wqCurrentAnswered = false;

    document.getElementById('wq-current-num').textContent = wqIndex + 1;
    document.getElementById('wq-score-display').textContent = wqScore;
    document.getElementById('wq-question-text').textContent = q.q;

    const mcContainer = document.getElementById('wq-answers-mc');
    const tfContainer = document.getElementById('wq-answers-tf');
    mcContainer.innerHTML = '';

    if (q.type === 'mc') {
        mcContainer.style.display = 'grid';
        tfContainer.style.display = 'none';
        const colors = ['wq-opt-a', 'wq-opt-b', 'wq-opt-c', 'wq-opt-d'];
        q.options.forEach((opt, i) => {
            const btn = document.createElement('button');
            btn.className = `wq-answer-btn ${colors[i] || ''}`;
            btn.textContent = opt;
            btn.onclick = () => wqSelectAnswer(i === q.correct, btn);
            mcContainer.appendChild(btn);
        });
    } else {
        mcContainer.style.display = 'none';
        tfContainer.style.display = 'flex';
        const yesBtn = document.getElementById('wq-tf-yes');
        const noBtn = document.getElementById('wq-tf-no');
        // Buttons von der vorherigen Ja/Nein-Frage zurücksetzen (Status + Markierungen)
        [yesBtn, noBtn].forEach((btn) => {
            btn.disabled = false;
            btn.classList.remove('wq-correct', 'wq-wrong');
        });
        yesBtn.onclick = () => wqSelectAnswer(q.correct === true, yesBtn);
        noBtn.onclick = () => wqSelectAnswer(q.correct === false, noBtn);
    }

    wqStartTimer();
}

function wqStartTimer() {
    const bar = document.getElementById('wq-timer-bar');
    bar.style.transition = 'none';
    bar.style.width = '100%';
    // Reflow erzwingen, damit die Transition danach sauber startet
    void bar.offsetWidth;
    bar.style.transition = `width ${WQ_TIME_LIMIT_SEC}s linear`;
    bar.style.width = '0%';

    wqQuestionStartTime = Date.now();
    clearTimeout(wqTimeoutId);
    wqTimeoutId = setTimeout(() => {
        if (!wqCurrentAnswered) wqSelectAnswer(false, null);
    }, WQ_TIME_LIMIT_SEC * 1000);
}

function wqSelectAnswer(isCorrect, clickedBtn) {
    if (wqCurrentAnswered) return;
    wqCurrentAnswered = true;
    clearTimeout(wqTimeoutId);

    document.getElementById('wq-timer-bar').style.transition = 'none';

    const elapsedSec = (Date.now() - wqQuestionStartTime) / 1000;
    const remainingRatio = Math.max(0, 1 - elapsedSec / WQ_TIME_LIMIT_SEC);
    const points = isCorrect ? Math.round(500 + 500 * remainingRatio) : 0;

    wqScore += points;
    if (isCorrect) wqCorrectCount++;

    // Buttons optisch sperren + richtige/falsche Antwort markieren
    const q = wqRound[wqIndex];
    if (q.type === 'mc') {
        const buttons = document.querySelectorAll('#wq-answers-mc .wq-answer-btn');
        buttons.forEach((b, i) => {
            b.disabled = true;
            if (i === q.correct) b.classList.add('wq-correct');
            else if (b === clickedBtn) b.classList.add('wq-wrong');
        });
    } else {
        document.getElementById('wq-tf-yes').disabled = true;
        document.getElementById('wq-tf-no').disabled = true;
        const correctBtn = q.correct === true ? document.getElementById('wq-tf-yes') : document.getElementById('wq-tf-no');
        correctBtn.classList.add('wq-correct');
        if (clickedBtn && clickedBtn !== correctBtn) clickedBtn.classList.add('wq-wrong');
    }

    // Kurze Pause, damit man die grün/rot markierte Antwort noch bewusst sehen kann,
    // bevor zur Punkte-/Erklärungs-Ansicht gewechselt wird (Feedback: 600ms war zu knapp zum Lesen).
    wqFeedbackTimeoutId = setTimeout(() => wqShowFeedback(isCorrect, points, q.explain), 1800);
}

function wqShowFeedback(isCorrect, points, explain) {
    document.getElementById('wq-question-view').style.display = 'none';
    document.getElementById('wq-feedback-view').style.display = 'block';

    const icon = document.getElementById('wq-feedback-icon');
    icon.textContent = isCorrect ? '✅' : '❌';
    icon.className = 'wq-feedback-icon ' + (isCorrect ? 'wq-feedback-correct' : 'wq-feedback-wrong');

    document.getElementById('wq-feedback-points').textContent = isCorrect ? `+${points} Punkte` : 'Leider falsch';
    document.getElementById('wq-feedback-explain').textContent = explain;
}

function wqNextQuestion() {
    wqIndex++;
    document.getElementById('wq-feedback-view').style.display = 'none';

    if (wqIndex < wqRound.length) {
        document.getElementById('wq-question-view').style.display = 'block';
        wqRenderQuestion();
    } else {
        wqShowResults();
    }
}

function wqGetTier(correctCount) {
    if (correctCount >= 9) return { label: 'Profi', emoji: '🟢', color: '#27ae60', text: 'Wow, richtig stark! Du kennst dich schon richtig gut aus.' };
    if (correctCount >= 6) return { label: 'Fortgeschritten', emoji: '🟡', color: '#f39c12', text: 'Schon ziemlich gut! Mit ein bisschen mehr Übung wird das ein Profi-Ergebnis.' };
    if (correctCount >= 3) return { label: 'Einsteiger', emoji: '🟠', color: '#e67e22', text: 'Ein guter Anfang – da geht aber sicher noch mehr!' };
    return { label: 'Noob', emoji: '🔴', color: '#e74c3c', text: 'Kein Grund zur Sorge, das lässt sich lernen – am besten gleich nochmal probieren!' };
}

function wqShowResults() {
    document.getElementById('wq-question-view').style.display = 'none';
    document.getElementById('wq-feedback-view').style.display = 'none';
    document.getElementById('wq-results-view').style.display = 'block';

    const tier = wqGetTier(wqCorrectCount);
    const tierEl = document.getElementById('wq-results-tier');
    tierEl.innerHTML = `${tier.emoji} <span style="color:${tier.color}">${tier.label}</span>`;
    document.getElementById('wq-results-tier-text').textContent = tier.text;
    document.getElementById('wq-results-score').textContent = `${wqScore} Punkte`;
    document.getElementById('wq-results-correct').textContent = `${wqCorrectCount} von ${wqRound.length} richtig beantwortet`;
}
