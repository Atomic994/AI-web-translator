const long = document.querySelector("#long-2001");
long.textContent = "L".repeat(2001);

document.querySelector("#block-a").textContent = "A".repeat(800);
document.querySelector("#block-b").textContent = "B".repeat(800);
document.querySelector("#block-c").textContent = "C".repeat(800);

document.querySelector("#mutate").addEventListener("click", () => {
  for (let index = 0; index < 500; index++) {
    const marker = document.createElement("i");
    marker.hidden = true;
    marker.dataset.transstackFixtureMutation = String(index);
    document.querySelector("#v8-article").append(marker);
  }
});

let appended = 0;
document.querySelector("#append-more").addEventListener("click", () => {
  const article = document.querySelector("#v8-article");
  for (let index = 0; index < 6; index++) {
    appended += 1;
    const paragraph = document.createElement("p");
    paragraph.id = `late-${appended}`;
    paragraph.textContent = `Später geladener Absatz ${appended} beschreibt die nächste Rücksendung.`;
    article.append(paragraph);
  }
});

document.querySelector("#change-virtual").addEventListener("click", () => {
  document.querySelector("#virtual-one").textContent =
    "Der virtuell wiederverwendete Eintrag beschreibt eine neue Bestellung.";
});
