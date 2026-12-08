const resumeDocs = {
  resume: {
    file: "resume/Emmanuel_Akyea_Ntow_Resume.pdf",
    download: "Emmanuel_Akyea_Ntow_Resume.pdf",
    name: "one-page resume",
  },
  cv: {
    file: "resume/Emmanuel_Akyea_Ntow_CV.pdf",
    download: "Emmanuel_Akyea_Ntow_CV.pdf",
    name: "full CV",
  },
};

const resumeFrame = document.getElementById("resume-frame");
const resumeTabs = document.querySelectorAll(".resume-tab");

const showResumeDoc = (key) => {
  const doc = resumeDocs[key];
  if (!doc || !resumeFrame) return;
  resumeFrame.src = `${doc.file}#view=FitH`;
  resumeFrame.title = `Emmanuel Akyea Ntow, ${doc.name} (PDF)`;
  document.getElementById("resume-open").href = doc.file;
  document.getElementById("resume-mobile-open").href = doc.file;
  document.getElementById("resume-mobile-name").textContent = doc.name;
  const download = document.getElementById("resume-download");
  download.href = doc.file;
  download.setAttribute("download", doc.download);
  resumeTabs.forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.doc === key)));
};

resumeTabs.forEach((tab) => {
  tab.setAttribute("role", "button");
  tab.addEventListener("click", (event) => {
    event.preventDefault();
    showResumeDoc(tab.dataset.doc);
    history.replaceState(null, "", tab.dataset.doc === "cv" ? "#cv" : location.pathname);
  });
  tab.addEventListener("keydown", (event) => {
    if (event.key === " ") {
      event.preventDefault();
      tab.click();
    }
  });
});

if (location.hash === "#cv") showResumeDoc("cv");
