document.addEventListener("DOMContentLoaded", function () {
    const table = document.getElementById("todayAppointmentTable");
    const pageSizeSelect = document.getElementById("appointmentPageSize");
    const prevButton = document.getElementById("appointmentPrev");
    const nextButton = document.getElementById("appointmentNext");
    const pageInfo = document.getElementById("appointmentPageInfo");
    const showingInfo = document.getElementById("appointmentShowing");

    if (!table || !pageSizeSelect || !prevButton || !nextButton || !pageInfo || !showingInfo) {
        return;
    }

    const rows = Array.from(table.querySelectorAll("tbody tr.appointment-row"));
    let currentPage = 1;
    let pageSize = parseInt(pageSizeSelect.value, 10) || 5;

    function updatePagination() {
        const totalRows = rows.length;
        const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

        currentPage = Math.min(currentPage, totalPages);

        const startIndex = (currentPage - 1) * pageSize;
        const endIndex = Math.min(startIndex + pageSize, totalRows);

        rows.forEach((row, index) => {
            if (index >= startIndex && index < endIndex) {
                row.style.removeProperty("display");
            } else {
                row.style.setProperty("display", "none", "important");
            }
        });

        showingInfo.textContent =
            `Showing ${totalRows ? startIndex + 1 : 0}–${endIndex} of ${totalRows} appointments`;
        pageInfo.textContent = `${currentPage} / ${totalPages}`;
        prevButton.disabled = currentPage === 1;
        nextButton.disabled = currentPage >= totalPages || totalRows === 0;
    }

    pageSizeSelect.addEventListener("change", function () {
        pageSize = parseInt(this.value, 10) || 5;
        currentPage = 1;
        updatePagination();
    });

    prevButton.addEventListener("click", function () {
        if (currentPage > 1) {
            currentPage--;
            updatePagination();
        }
    });

    nextButton.addEventListener("click", function () {
        const totalPages = Math.ceil(rows.length / pageSize);

        if (currentPage < totalPages) {
            currentPage++;
            updatePagination();
        }
    });

    updatePagination();
});
