// Every document the Resume page can show, keyed by the tab's data-doc (also the URL hash).
const resumeDocs = {
  cv: { file: "resume/Emmanuel_Akyea_Ntow_CV.pdf", name: "Full CV" },
  resume: { file: "resume/Emmanuel_Akyea_Ntow_Resume.pdf", name: "One-page resume (Backend and Cloud)" },
  "embedded-iot": { file: "resume/Emmanuel_Akyea_Ntow_Resume_Embedded_IoT.pdf", name: "Embedded Systems and IoT resume" },
  "cloud-devops": { file: "resume/Emmanuel_Akyea_Ntow_Resume_Cloud_DevOps.pdf", name: "Cloud and DevOps resume" },
  "network-security": { file: "resume/Emmanuel_Akyea_Ntow_Resume_Network_Security.pdf", name: "Network and Security resume" },
};
const DEFAULT_DOC = "cv";

const resumeFrame = document.getElementById("resume-frame");
const resumeTabs = document.querySelectorAll(".resume-tab");

const showResumeDoc = (key) => {
  const doc = resumeDocs[key];
  if (!doc || !resumeFrame) return;
  resumeFrame.src = doc.file;
  resumeFrame.title = `Emmanuel Akyea Ntow, ${doc.name} (PDF)`;
  document.getElementById("resume-current-name").textContent = doc.name;
  document.getElementById("resume-open").href = doc.file;
  document.getElementById("resume-mobile-open").href = doc.file;
  document.getElementById("resume-mobile-name").textContent = doc.name;
  const download = document.getElementById("resume-download");
  download.href = doc.file;
  download.setAttribute("download", doc.file.split("/").pop());
  resumeTabs.forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.doc === key)));
};

resumeTabs.forEach((tab) => {
  tab.setAttribute("role", "button");
  tab.addEventListener("click", (event) => {
    event.preventDefault();
    showResumeDoc(tab.dataset.doc);
    const key = tab.dataset.doc;
    history.replaceState(null, "", key === DEFAULT_DOC ? location.pathname : `#${key}`);
  });
  tab.addEventListener("keydown", (event) => {
    if (event.key === " ") {
      event.preventDefault();
      tab.click();
    }
  });
});

const linked = location.hash.slice(1);
if (resumeDocs[linked]) showResumeDoc(linked);
