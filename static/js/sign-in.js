const phoneInput = document.getElementById("phoneInput");
const continueBtn = document.getElementById("continueBtn");
const screenSignIn = document.getElementById("screenSignIn");
const screenOtp = document.getElementById("screenOtp");
const signinScene = document.getElementById("signinScene");
const otpScene = document.getElementById("otpScene");
const otpPhoneDisplay = document.getElementById("otpPhoneDisplay");
const editNumberBtn = document.getElementById("editNumberBtn");
const doneBtn = document.getElementById("doneBtn");
const doneBtnText = document.getElementById("doneBtnText");
const doneBtnSpinner = document.getElementById("doneBtnSpinner");
const loginProgress = document.getElementById("loginProgress");
let isVerifyingOtp = false;

function getCookie(name) {
  const cookies = document.cookie ? document.cookie.split(";") : [];
  for (const cookie of cookies) {
    const trimmed = cookie.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return "";
}

function getCsrfToken() {
  return (
    getCookie("csrftoken") ||
    document.querySelector('#loginForm input[name="csrfmiddlewaretoken"]')?.value ||
    ""
  );
}

// enable Continue only with 10 digit number
phoneInput.addEventListener("input", () => {
  phoneInput.value = phoneInput.value.replace(/\D/g, "").slice(0, 10);
  continueBtn.disabled = phoneInput.value.length !== 10;
});

// service tiles
document.querySelectorAll(".service-tile").forEach((tile) => {
  tile.addEventListener("click", () => {
    document
      .querySelectorAll(".service-tile")
      .forEach((t) => t.classList.remove("active"));
    tile.classList.add("active");
  });
});

function maskNumber(num) {
  if (num.length < 5) return num + "*****";
  return num.slice(0, 5) + "*****";
}

function goToOtp() {
  screenSignIn.classList.remove("active");
  screenOtp.classList.add("active");
  screenOtp.classList.add("fade-in");
  if (typeof window.setAuthSlide === "function") {
    window.setAuthSlide(1);
  }
  otpPhoneDisplay.textContent = maskNumber(phoneInput.value || "81022");
  startTimer();
  setTimeout(() => document.querySelector(".otp-box").focus(), 100);
}

function goToSignIn() {
  screenOtp.classList.remove("active");
  screenSignIn.classList.add("active");
  screenSignIn.classList.add("fade-in");
  if (typeof window.setAuthSlide === "function") {
    window.setAuthSlide(0);
  }
}

//login screen - continue btn

async function handleContinue() {
  if (continueBtn.disabled) return;

  const form = document.getElementById("loginForm");
  const csrfToken = getCsrfToken();
  const formData = new FormData(form);
  formData.set("csrfmiddlewaretoken", csrfToken);

  try {
    const response = await fetch(form.dataset.checkUrl, {
      method: "POST",
      headers: {
        "X-CSRFToken": csrfToken,
      },
      body: formData,
    });

    const data = await response.json();

    if (!data.success) {
      toastr.error(data.message);
      return;
    }

    otpPhoneDisplay.textContent = maskNumber(phoneInput.value);
    goToOtp();
  } catch (error) {
    toastr.error("Something went wrong.");
  }
}

// Continue button click
continueBtn.addEventListener("click", handleContinue);

// Press Enter in the phone input
phoneInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
        e.preventDefault();

        if (!continueBtn.disabled) {
            handleContinue();
        }
    }
});


//otp screen - done btn
// document.getElementById("doneBtn").addEventListener("click", function () {

//     const otp = otpBoxes.map(box => box.value).join("");

//     if (otp.length !== 6) {
//         toastr.error("Please enter 6 digit OTP.");
//         return;
//     }

//     const form = document.getElementById("loginForm");
//     const formData = new FormData(form);

//     formData.append("otp", otp);

//     fetch(form.dataset.loginUrl, {
//         method: "POST",
//         headers: {
//             "X-CSRFToken": document.querySelector("[name=csrfmiddlewaretoken]").value,
//         },
//         body: formData
//     })
//     .then(res => res.json())
//     .then(data => {

//         if (!data.success) {
//             toastr.error(data.message);
//             return;
//         }

//         toastr.success(data.message);

//         setTimeout(() => {
//             window.location.href = data.redirect;
//         }, 1000);

//     })
//     .catch(() => {
//         toastr.error("Something went wrong.");
//     });

// });



editNumberBtn.addEventListener("click", (e) => {
  e.preventDefault();
  goToSignIn();
});

// OTP boxes: auto advance / backspace / paste
const otpBoxes = Array.from(document.querySelectorAll(".otp-box"));
otpBoxes.forEach((box, i) => {
  box.addEventListener("input", () => {
    box.value = box.value.replace(/\D/g, "").slice(0, 1);
    box.classList.toggle("filled", box.value.length === 1);
    if (box.value && otpBoxes[i + 1]) otpBoxes[i + 1].focus();
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && !box.value && otpBoxes[i - 1]) {
      otpBoxes[i - 1].focus();
    }
  });
  box.addEventListener("paste", (e) => {
    e.preventDefault();
    const digits = (e.clipboardData.getData("text") || "")
      .replace(/\D/g, "")
      .slice(0, 4)
      .split("");
    digits.forEach((d, idx) => {
      if (otpBoxes[idx]) {
        otpBoxes[idx].value = d;
        otpBoxes[idx].classList.add("filled");
      }
    });
    if (otpBoxes[digits.length]) otpBoxes[digits.length].focus();
  });
});


async function handleDone() {
    if (isVerifyingOtp) return;

    const otp = otpBoxes.map(box => box.value).join("");

    if (otp.length !== 6) {
        toastr.error("Please enter 6 digit OTP.");

        // Focus the first empty OTP box
        const firstEmptyBox = otpBoxes.find(box => !box.value);
        if (firstEmptyBox) {
            firstEmptyBox.focus();
        }

        return;
    }

    const form = document.getElementById("loginForm");
    const csrfToken = getCsrfToken();
    const formData = new FormData(form);

    formData.set("csrfmiddlewaretoken", csrfToken);
    formData.set("otp", otp);

    isVerifyingOtp = true;
    doneBtn.disabled = true;
    doneBtn.setAttribute("aria-busy", "true");
    doneBtnText.textContent = "Signing in...";
    doneBtnSpinner.classList.remove("hidden");
    loginProgress.textContent = "Verifying your OTP. Please wait...";
    loginProgress.classList.remove("hidden");
    otpBoxes.forEach(box => { box.disabled = true; });

    let redirecting = false;
    try {
        const response = await fetch(form.dataset.loginUrl, {
            method: "POST",
            headers: {
                "X-CSRFToken": csrfToken,
            },
            body: formData
        });

        const data = await response.json();

        if (!data.success) {
            toastr.error(data.message);
            return;
        }

        if (!data.redirect) {
            toastr.error("Unable to continue after sign-in.");
            return;
        }

        redirecting = true;
        window.location.replace(data.redirect);
    } catch (error) {
        toastr.error("Something went wrong.");
    } finally {
        if (!redirecting) {
            isVerifyingOtp = false;
            doneBtn.disabled = false;
            doneBtn.setAttribute("aria-busy", "false");
            doneBtnText.textContent = "Done";
            doneBtnSpinner.classList.add("hidden");
            loginProgress.textContent = "";
            loginProgress.classList.add("hidden");
            otpBoxes.forEach(box => { box.disabled = false; });
        }
    }
}


// Click Done
doneBtn.addEventListener("click", handleDone);


// Press Enter in any OTP box
otpBoxes.forEach(box => {
    box.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
            e.preventDefault();
            handleDone();
        }
    });
});


// resend timer
let timerInterval;
function startTimer() {
  clearInterval(timerInterval);
  let seconds = 34;
  const timerEl = document.getElementById("timer");
  const resendLink = document.getElementById("resendLink");
  resendLink.classList.add("hidden");
  timerEl.parentElement.classList.remove("hidden");
  timerEl.textContent = "00:" + String(seconds).padStart(2, "0");
  timerInterval = setInterval(() => {
    seconds--;
    if (seconds <= 0) {
      clearInterval(timerInterval);
      timerEl.parentElement.classList.add("hidden");
      resendLink.classList.remove("hidden");
    } else {
      timerEl.textContent = "00:" + String(seconds).padStart(2, "0");
    }
  }, 1000);
}

document.getElementById("resendLink").addEventListener("click", (e) => {
  e.preventDefault();
  startTimer();
  otpBoxes.forEach((b) => {
    b.value = "";
    b.classList.remove("filled");
  });
  otpBoxes[0].focus();
});

// document.getElementById("doneBtn").addEventListener("click", () => {
//   const code = otpBoxes.map((b) => b.value).join("");
//   if (code.length === 6) {
//     alert("OTP verified: " + code);
//   } else {
//     otpBoxes.find((b) => !b.value)?.focus();
//   }
// });


// On close btn redirect for login if closebtn exists
const closeBtn = document.getElementById("closeBtn");

if (closeBtn) {
    closeBtn.addEventListener("click", function () {
        window.location.href = this.dataset.url;
    });
}


// GAuth
const googleSigninBtn = document.getElementById("googleSigninBtn");

if (googleSigninBtn) {
    googleSigninBtn.addEventListener("click", function () {
        window.location.href =
            "/user/google/login/?mode=signin";
    });
}

const urlParams = new URLSearchParams(window.location.search);
const googleError = urlParams.get("google_error");

if (googleError) {
    toastr.error(googleError);

    // Remove the error from the URL
    window.history.replaceState(
        {},
        document.title,
        window.location.pathname
    );
}
