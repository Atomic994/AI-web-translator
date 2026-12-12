document.querySelector("#append").addEventListener("click", () => {
  const paragraph = document.createElement("p");
  paragraph.textContent = "Ce nouveau paragraphe explique comment vérifier une commande fictive.";
  document.querySelector("article").append(paragraph);
});
