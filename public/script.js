const form = document.getElementById('uploadForm');
const submitBtn = document.getElementById('submitBtn');
const errorBanner = document.getElementById('errorBanner');
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('resume');
const filenameLabel = document.getElementById('filename');

fileInput.addEventListener('change', () => {
  if (fileInput.files.length > 0) {
    filenameLabel.textContent = fileInput.files[0].name;
    filenameLabel.classList.remove('placeholder');
  }
});

// Basic drag styling feedback (the input itself already covers the dropzone)
['dragenter', 'dragover'].forEach((evt) => {
  dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-active');
  });
});
['dragleave', 'drop'].forEach((evt) => {
  dropzone.addEventListener(evt, () => dropzone.classList.remove('drag-active'));
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideError();

  const resumeFile = fileInput.files[0];
  const jobDescription = document.getElementById('jobDescription').value;

  if (!resumeFile) {
    showError('Please choose a resume file first.');
    return;
  }

  const formData = new FormData();
  formData.append('resume', resumeFile);
  formData.append('jobDescription', jobDescription);

  submitBtn.disabled = true;
  submitBtn.textContent = 'Analyzing…';

  try {
    const res = await fetch('/analyze', { method: 'POST', body: formData });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Something went wrong.');
    }

    // Hand the structured result to the report page
    sessionStorage.setItem('fitscore_report', JSON.stringify(data));
    sessionStorage.setItem('fitscore_filename', resumeFile.name);
    window.location.href = 'results.html';
  } catch (err) {
    showError(err.message);
    submitBtn.disabled = false;
    submitBtn.textContent = 'Analyze resume';
  }
});

function showError(message) {
  errorBanner.textContent = message;
  errorBanner.classList.remove('hidden');
}

function hideError() {
  errorBanner.classList.add('hidden');
}
