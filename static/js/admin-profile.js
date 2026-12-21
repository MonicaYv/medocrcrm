document.addEventListener("DOMContentLoaded", function () {
  const inputs = document.querySelectorAll('input[type="file"][data-upload-url]');
  if (!inputs.length) return;

  inputs.forEach((input) => input.addEventListener("change", async function () {
    const photo = input.files && input.files[0];
    if (!photo) return;

    const formData = new FormData();
    formData.append("profile_photo", photo);

    try {
      const response = await fetch(input.dataset.uploadUrl, {
        method: "POST",
        headers: {
          "X-CSRFToken":
            document.querySelector('meta[name="csrf-token"]')?.content || "",
        },
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Unable to upload the profile picture.");
      }

      const imageUrl = `${result.image_url}?v=${Date.now()}`;
      const profileImages = document.querySelectorAll('[id="admin-profile-photo"]');
      profileImages.forEach((image) => {
        image.src = imageUrl;
        image.classList.remove("hidden");
        image.style.display = "";
        if (image.closest(".pharmacy-profile-photo-frame")) {
          image.className = "block h-full w-full rounded-xl bg-[#EBF3FE] object-cover";
          image.style.cssText = "display:block;width:100%;height:100%;border-radius:12px;object-fit:cover";
        }
      });
      const fallback = document.getElementById("admin-profile-photo-fallback");
      if (fallback) fallback.style.display = "none";
      const sidebarImage = document.getElementById("sidebar-profile-photo");
      if (sidebarImage) {
        sidebarImage.src = imageUrl;
        sidebarImage.classList.remove("hidden");
      }
      document.getElementById("sidebar-profile-initials")?.classList.add("hidden");
      document.getElementById("admin-profile-initials")?.classList.add("hidden");
      document.querySelectorAll(".header-profile-photo").forEach((headerImage) => {
        headerImage.src = imageUrl;
      });
      const identityAvatar = document.getElementById("identity-avatar");
      if (identityAvatar) {
        identityAvatar.innerHTML = "";
        const identityImage = document.createElement("img");
        identityImage.src = imageUrl;
        identityImage.alt = "Hospital logo";
        identityImage.className = "w-full h-full object-cover";
        identityAvatar.appendChild(identityImage);
      }
      if (window.toastr) {
        window.toastr.success("Admin profile picture updated.");
      }
    } catch (error) {
      if (window.toastr) {
        window.toastr.error(error.message || "Unable to upload the profile picture.");
      } else {
        console.error("Lab admin profile photo upload failed:", error);
      }
    } finally {
      input.value = "";
    }
  }));
});
