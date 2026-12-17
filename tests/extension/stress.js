const count = Math.max(1, Math.min(240, Number(new URLSearchParams(location.search).get("n")) || 50));
const article = document.querySelector("#stress-article");
for (let index = 1; index <= count; index += 1) {
  const paragraph = document.createElement("p");
  paragraph.id = `stress-${index}`;
  paragraph.textContent =
    `Abschnitt ${index}: Diese synthetische Hilfe erklärt die Bestellung, die Prüfung und die Rücksendung in einem Satz.`;
  article.append(paragraph);
}
