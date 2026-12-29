const colorHexMap = {
  "living-coral": "#FF6F61",
  "dark-blue": "#123456",
  "violet-sky": "#6B79F5",
  "light-sea-green": "#3AAFA9",
  "dodger-blue": "#007BFF",
  "light-dodger-blue": "#EEF6FF",
//   "dodger-blue": "#1A7A5E",
  "light-dodger-blue": "#DDEBE7",
};

let selectedColor = colorHexMap[window.colorData?.primary_bg] || "#007BFF";
let bgColor = colorHexMap[window.colorData?.text] || "#007BFF";

/******Initializes map, geolocation, icons, and utility functions for fetching and displaying healthcare amenities.******/

// Declare global variables for map, location coordinates, markers, and places
let map;
let currentLat, currentLon;
let savedPlaces = [];
let searchHistory = [];
let activeMarkers = [];
let allFetchedPlaces = [];
let searchSuggestionPlaces = [];
let nearbySuggestionSort = "distance";
let nearbySuggestionServices = new Set();
let routeLines = [];
let lastLat, lastLon, lastPlace;
let routingControl;
let searchAbortController;
let debounceTimer;
let currentMode = "auto";
let geoWatchId = null;
let userLocationMarker = null;
let navigationMarker = null;
let activeRouteCoordinates = [];
let activeRouteSteps = [];
let activeNavigationStepIndex = -1;

function getDialablePhoneNumber(value) {
    const phoneNumber = String(value ?? "").trim();
    const digits = phoneNumber.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) return null;

    return `${phoneNumber.startsWith("+") ? "+" : ""}${digits}`;
}

const locationDiv = document.getElementById("user-location");

const profileCity = locationDiv?.dataset.city || "";
const profileState = locationDiv?.dataset.state || "";
const profileAddress = locationDiv?.dataset.address || "";
const profilePincode = locationDiv?.dataset.pincode || "";


// Define tags to query different types of healthcare amenities
const amenityTags = {
    hospital: 'hospital',
    doctor: 'doctors',
    pharmacy: 'pharmacy',
    // lab: 'laboratory'
    lab: 'laboratory|clinic|diagnostic'
};

// Define custom Leaflet icons for different amenity types
const icons = {
hospital: L.icon({
    iconUrl: '/static/images/hospital-marker.svg',
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -30]
}),
doctor: L.icon({
    iconUrl: '/static/images/doctor-marker.svg',
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -30]
}),
pharmacy: L.icon({
    iconUrl: '/static/images/pharmacy-marker.svg',
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -30]
}),
lab: L.icon({
    iconUrl: '/static/images/lab-marker.svg',
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -30]
})
};

$(document).ready(function () {
if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
        showLocation, showError, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 20000,
        });
} else {
    showError({ message: "Geolocation is not supported by this browser." });
}

// Primary tile service configured with this CRM, with Esri fallback if unreachable.
const tile_url = "http://192.168.1.107:3090/styles/light-mode-nopoi/256/{z}/{x}/{y}.png";
const fallback_tile_url = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";

function addBaseTileLayer(targetMap) {
    let errorCount = 0;
    let switched = false;
    const primaryLayer = L.tileLayer(tile_url, {
        maxZoom: 19,
        minZoom: 4,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(targetMap);

    primaryLayer.on("tileerror", function () {
        errorCount += 1;
        if (!switched && errorCount >= 2) {
            switched = true;
            if (targetMap.hasLayer(primaryLayer)) {
                targetMap.removeLayer(primaryLayer);
            }
            L.tileLayer(fallback_tile_url, {
                maxNativeZoom: 16,
                maxZoom: 19,
                minZoom: 4,
                attribution: "Tiles &copy; Esri",
            }).addTo(targetMap);
        }
    });
}

function scheduleMapResize() {
    setTimeout(function () {
        if (map) map.invalidateSize();
    }, 150);
}

$(window).on("resize", scheduleMapResize);

function createMapAt(latitude, longitude, zoom, label) {
    currentLat = Number(latitude);
    currentLon = Number(longitude);
    if (!Number.isFinite(currentLat) || !Number.isFinite(currentLon)) return false;
    if (map) map.remove();
    map = L.map("map").setView([currentLat, currentLon], zoom);
    addBaseTileLayer(map);
    userLocationMarker = L.marker([currentLat, currentLon]).addTo(map).bindPopup(label).openPopup();
    const locationText = document.getElementById("location-text");
    if (locationText) locationText.textContent = label;
    scheduleMapResize();
    return true;
}

// Initialize map with user's location
function showLocation(position) {
    currentLat = position.coords.latitude;
    currentLon = position.coords.longitude;
    let accuracy = position.coords.accuracy || 5000;

    if (map) map.remove();
    map = L.map("map").setView([currentLat, currentLon], 15);
    addBaseTileLayer(map);
    const locationText = document.getElementById("location-text");
    if (locationText) locationText.textContent = "Current location";
    scheduleMapResize();

    // Draw a circle around the current location to show accuracy
    if (accuracy < 5000) {
        localStorage.setItem("best_location", JSON.stringify({
            lat: currentLat,
            lon: currentLon,
            accuracy: accuracy,
            timestamp: Date.now()
        }));
        L.circle([currentLat, currentLon], {
            radius: accuracy,
            color: '#6B79F5',
            fillColor: '#6B79F5',
            fillOpacity: 0.15,
            weight: 1
        }).addTo(map);
    }

    // If accuracy is poor, use warning marker + reverse geocode
    if (accuracy > 5000) {
        toastr.info("Your location may be inaccurate. Falling back to default location.");
        let cached = null;
        try {
            cached = JSON.parse(localStorage.getItem("best_location") || "null");
        } catch (error) {
            console.warn("Saved location could not be read:", error);
        }

        if (cached && Number.isFinite(Number(cached.lat)) && Number.isFinite(Number(cached.lon))) {
            console.log("Using fallback from localStorage:", cached);
            createMapAt(cached.lat, cached.lon, 14, "Saved location");
        }
        else {
            fetch("reverse_geocode/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": getCookie("csrftoken")
            },
            body: JSON.stringify({ 
                lat: currentLat,
                lng: currentLon,
                profile_city: profileCity,
                profile_state: profileState,
                profile_address: profileAddress,
                profile_pincode: profilePincode})
            })
            .then(res => res.json())
            .then(data => {
                const fallbackLat = Number(data.latitude);
                const fallbackLon = Number(data.longitude);
                if (!Number.isFinite(fallbackLat) || !Number.isFinite(fallbackLon)) {
                    throw new Error("Profile location coordinates are invalid.");
                }
                currentLat = fallbackLat;
                currentLon = fallbackLon;
                const locationName = data.location_name || `${profileCity}, ${profileState}`;
                createMapAt(currentLat, currentLon, 13, locationName);
            })
            .catch(err => {
                toastr.error("Could not determine location.");
                console.error("Reverse geocode fail:", err);
            });
        }
    } else {
        // Good accuracy, show regular marker
        console.log("Current Lat:", currentLat, "Current Lon:", currentLon);
        userLocationMarker = L.marker([currentLat, currentLon])
        .addTo(map)
        .bindPopup("You are here")
        .openPopup();
    }
    console.log("Map initialized at:", currentLat, currentLon);
}

// function showError(error) {
//     toastr.error("Error getting location: " + error.message);
// }

// ==========================================
// SHARE PLACE
// ==========================================

function sharePlace(place) {

    const title = place.title || place.name || "Healthcare Location";

    const address = place.address || "";

    const lat = place.lat ?? place.latitude;
    const lon = place.lon ?? place.longitude;

    const shareText = `${title}\n${address}`;

    const shareUrl = (
        lat != null && lon != null
    )
        ? `${window.location.origin}/maps/?lat=${lat}&lng=${lon}`
        : window.location.href;

    // Native mobile/browser share
    if (navigator.share) {

        navigator.share({
            title: title,
            text: shareText,
            url: shareUrl
        })
        .then(() => {
            console.log("Place shared successfully");
        })
        .catch(err => {
            // User cancelled share dialog
            if (err.name !== "AbortError") {
                console.error("Share failed:", err);
            }
        });

        return;
    }

    // Desktop fallback
    const fallbackText = `${title}\n${address}\n${shareUrl}`;

    if (navigator.clipboard) {

        navigator.clipboard.writeText(fallbackText)
            .then(() => {
                toastr.success("Location link copied!");
            })
            .catch(err => {
                console.error("Clipboard error:", err);
                toastr.error("Could not share location.");
            });

    } else {

        toastr.info("Sharing is not supported on this browser.");
    }
}

function showError(error) {
    console.error("Geolocation Error:", error);
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem("best_location") || "null"); } catch (_) {}
    const cacheIsUsable = cached && Number.isFinite(Number(cached.lat)) &&
        Number.isFinite(Number(cached.lon)) && Date.now() - Number(cached.timestamp || 0) < 30 * 86400000;
    if (cacheIsUsable && createMapAt(cached.lat, cached.lon, 14, "Saved location")) {
        toastr.info("Using your saved location. Enable location access for a more accurate result.");
        return;
    }

    fetch("reverse_geocode/", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRFToken": getCookie("csrftoken") },
        body: JSON.stringify({
            profile_city: profileCity,
            profile_state: profileState,
            profile_address: profileAddress,
            profile_pincode: profilePincode,
        }),
    })
        .then(response => response.ok ? response.json() : Promise.reject(new Error("Profile location unavailable")))
        .then(data => {
            if (!createMapAt(data.latitude, data.longitude, 13, data.location_name || "Your profile location")) {
                throw new Error("Profile location coordinates are invalid");
            }
            toastr.info("Showing your profile location. Enable location access for a more accurate result.");
        })
        .catch(() => {
            createMapAt(19.0760, 72.8777, 5, "Location unavailable");
            toastr.warning("Could not determine your location. Showing a broad map view.");
        });
}

function clearMarkers() {
    activeMarkers.forEach(marker => map.removeLayer(marker));
    activeMarkers = [];
}

function getNavigationIcon(heading = 0) {
    return L.divIcon({
        className: "navigation-arrow-marker",
        html: `<span class="material-symbols-outlined" style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:#007BFF;color:#fff;box-shadow:0 2px 6px #0005;transform:rotate(${heading}deg)">navigation</span>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18]
    });
}

function getDestinationIcon() {
    return L.divIcon({
        className: "destination-flag-marker",
        html: `<span class="material-symbols-outlined" style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border:2px solid #fff;border-radius:50%;background:#dc2626;color:#fff;box-shadow:0 2px 6px #0005">flag</span>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18]
    });
}

function getBearing(from, to) {
    const toRadians = degrees => degrees * Math.PI / 180;
    const toDegrees = radians => (radians * 180 / Math.PI + 360) % 360;
    const lat1 = toRadians(from[0]);
    const lat2 = toRadians(to[0]);
    const longitudeDifference = toRadians(to[1] - from[1]);
    const y = Math.sin(longitudeDifference) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) -
        Math.sin(lat1) * Math.cos(lat2) * Math.cos(longitudeDifference);
    return toDegrees(Math.atan2(y, x));
}

function stopNavigation() {
    if (geoWatchId !== null) {
        navigator.geolocation.clearWatch(geoWatchId);
        geoWatchId = null;
    }
    if (navigationMarker) {
        map.removeLayer(navigationMarker);
        navigationMarker = null;
    }
    if (userLocationMarker && Number.isFinite(Number(currentLat)) && Number.isFinite(Number(currentLon))) {
        userLocationMarker.setLatLng([currentLat, currentLon]).addTo(map);
    }
    activeNavigationStepIndex = -1;
    $(".start-navigation").text("Start Navigation").prop("disabled", false);
    const guidance = document.getElementById("navigation-guidance");
    if (guidance) {
        guidance.textContent = "Navigation stopped. Start navigation to resume.";
    }
}

function distanceBetweenCoordinates(first, second) {
    const radians = degrees => degrees * Math.PI / 180;
    const latitudeDelta = radians(second[0] - first[0]);
    const longitudeDelta = radians(second[1] - first[1]);
    const latitude1 = radians(first[0]);
    const latitude2 = radians(second[0]);
    const haversine = Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(latitude1) * Math.cos(latitude2) *
        Math.sin(longitudeDelta / 2) ** 2;
    const boundedHaversine = Math.min(1, Math.max(0, haversine));
    return 6371000 * 2 * Math.atan2(
        Math.sqrt(boundedHaversine),
        Math.sqrt(1 - boundedHaversine)
    );
}

function getNearestRoutePointIndex(latitude, longitude) {
    let nearestIndex = 0;
    let nearestDistance = Infinity;

    activeRouteCoordinates.forEach((point, index) => {
        const distance = distanceBetweenCoordinates(
            [latitude, longitude],
            [Number(point[0]), Number(point[1])]
        );
        if (distance < nearestDistance) {
            nearestDistance = distance;
            nearestIndex = index;
        }
    });

    return nearestIndex;
}

function updateNavigationGuidance(latitude, longitude) {
    const guidance = document.getElementById("navigation-guidance");
    if (!guidance) return;
    if (!activeRouteCoordinates.length || !activeRouteSteps.length) {
        guidance.textContent = "Follow the route shown on the map.";
        return;
    }

    const routeIndex = getNearestRoutePointIndex(latitude, longitude);
    let nextStepIndex = activeRouteSteps.findIndex(step => {
        if (step.end_shape_index === null || step.end_shape_index === undefined) {
            return false;
        }
        const endIndex = Number(step.end_shape_index);
        return Number.isInteger(endIndex) && endIndex >= routeIndex;
    });
    if (nextStepIndex < 0) {
        nextStepIndex = activeRouteSteps.length - 1;
    }
    activeNavigationStepIndex = Math.max(activeNavigationStepIndex, nextStepIndex);

    const step = activeRouteSteps[activeNavigationStepIndex];
    const endIndex = step.end_shape_index === null || step.end_shape_index === undefined
        ? NaN
        : Number(step.end_shape_index);
    const target = Number.isInteger(endIndex) && endIndex >= 0
        ? activeRouteCoordinates[endIndex]
        : null;
    const distance = target
        ? distanceBetweenCoordinates(
            [latitude, longitude],
            [Number(target[0]), Number(target[1])]
        )
        : null;
    const distanceLabel = distance === null
        ? ""
        : distance >= 1000
            ? ` in ${(distance / 1000).toFixed(1)} km`
            : distance >= 30
                ? ` in ${Math.round(distance / 10) * 10} m`
                : "";
    const instruction = step.instruction || "Continue along the route";
    guidance.textContent = `Next: ${instruction}${distanceLabel}`;

    document.querySelectorAll("[data-navigation-step]").forEach(element => {
        const isCurrent = Number(element.dataset.navigationStep) === activeNavigationStepIndex;
        element.classList.toggle("rounded-md", isCurrent);
        element.classList.toggle("bg-blue-50", isCurrent);
        element.classList.toggle("font-semibold", isCurrent);
    });
}

function startNavigation() {
    if (!navigator.geolocation) {
        toastr.error("Live navigation is not supported by this browser.");
        return;
    }
    if (geoWatchId !== null) return;
    if (!activeRouteCoordinates.length) {
        toastr.error("Wait for the route to load before starting navigation.");
        return;
    }

    if (userLocationMarker) map.removeLayer(userLocationMarker);
    navigationMarker = L.marker([currentLat, currentLon], {
        icon: getNavigationIcon(),
        zIndexOffset: 1000
    }).addTo(map);
    activeNavigationStepIndex = -1;
    $(".start-navigation").text("Stop Navigation").prop("disabled", false);
    updateNavigationGuidance(currentLat, currentLon);

    geoWatchId = navigator.geolocation.watchPosition(position => {
        const latitude = Number(position.coords.latitude);
        const longitude = Number(position.coords.longitude);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            toastr.error("Your current location could not be read.");
            stopNavigation();
            return;
        }

        const heading = Number.isFinite(position.coords.heading) ?
            position.coords.heading : getBearing([currentLat, currentLon], [latitude, longitude]);
        currentLat = latitude;
        currentLon = longitude;
        if (!navigationMarker) return;
        navigationMarker.setLatLng([currentLat, currentLon]);
        navigationMarker.setIcon(getNavigationIcon(heading));
        map.panTo([currentLat, currentLon]);
        updateNavigationGuidance(currentLat, currentLon);
    }, error => {
        console.error("Live navigation location error:", error);
        toastr.error(error.message || "Unable to update your live location.");
        stopNavigation();
    }, {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 10000
    });
}

// Returns the value of a cookie by name, or null if not found
function getCookie(name) {
    let cookieValue = null;
    if (document.cookie && document.cookie !== '') {
        const cookies = document.cookie.split(';');
        for (let i = 0; i < cookies.length; i++) {
            const cookie = cookies[i].trim();
            if (cookie.substring(0, name.length + 1) === (name + '=')) {
            cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
            break;
            }
        }
    }
    return cookieValue;
}

    // Toggles map and list views with fade animation.
    $(".map-view").fadeIn(300);
    $(".listview").hide();
    
    // $('.view-toggle').change(function () {
    //     const isChecked = $(this).is(":checked");
    //     $('.view-toggle').prop('checked', isChecked);

    //     if (isChecked) {
    //     $(".listview").fadeOut(200, function () {
    //         $(".map-view").fadeIn(300);
    //     });
    //     } else {
    //     $(".map-view").fadeOut(200, function () {
    //         $(".listview").fadeIn(300);
    //     });
    //     }
    // });
    $('.view-toggle').change(function () {

    const isChecked = $(this).is(":checked");

    $('.view-toggle').prop('checked', isChecked);

    if (isChecked) {

        $(".listview").fadeOut(200, function () {
            $(".map-view").fadeIn(300, function () {
                if (map) {
                    map.invalidateSize();
                }
            });
        });

        // $("#mapViewLabel,#mapViewLabel2").css({
        //     color: bgColor,
        //     fontWeight: "600"
        // });

        // $("#listViewLabel,#listViewLabel2").css({
        //     color: "#888",
        //     fontWeight: "400"
        // });
        $("#mapViewLabel,#mapViewLabel2").css({
            backgroundColor: bgColor,
            color: "#fff",
            padding: "6px 12px",
            borderRadius: "6px",
            fontWeight: "600"
        });

        $("#listViewLabel,#listViewLabel2").css({
            backgroundColor: "transparent",
            color: "#666",
            fontWeight: "400"
        });

    } else {

        $(".map-view").fadeOut(200, function () {
            $(".listview").fadeIn(300, function () {

                // Automatically select Doctor tab
                const $doctorBtn = $('.list-search-btn').filter(function () {
                    return String($(this).data('type')).toLowerCase() === 'doctor';
                });

                if ($doctorBtn.length) {
                    $doctorBtn.trigger("click");
                }
            });
        });

        // $("#listViewLabel,#listViewLabel2").css({
        //     color: bgColor,
        //     fontWeight: "600"
        // });

        // $("#mapViewLabel,#mapViewLabel2").css({
        //     color: "#888",
        //     fontWeight: "400"
        // });
        $("#listViewLabel,#listViewLabel2").css({
            backgroundColor: bgColor,
            color: "#fff",
            padding: "6px 12px",
            borderRadius: "6px",
            fontWeight: "600"
        });

        $("#mapViewLabel,#mapViewLabel2").css({
            backgroundColor: "transparent",
            color: "#666",
            fontWeight: "400"
       });

    }

});



    /****** Handles fetching, displaying, and paginating nearby places by type in either map or list view  ******/

    // Fetch and display nearby places by type on map or list view.
function fetchPlaces(type, buttonElement, mode = "map") {
    $(".map-search-btn, .list-search-btn").removeClass(function(index, className) {
    return (className.match(/(^|\s)bg-\S+/g) || []).join(' ');
    });
    $(".map-search-btn, .list-search-btn").removeAttr("style");
    $(buttonElement).css('background-color', bgColor);
    $(buttonElement).css('color', 'white');

    if (!Number.isFinite(Number(currentLat)) || !Number.isFinite(Number(currentLon))) {
    toastr.error("Location not yet available");
    return;
    }

    clearMarkers();
    allFetchedPlaces = [];
    if (mode === "list") {
        $(".cards").empty().addClass("hidden");
        $("#pagination").empty().addClass("hidden");
        $(".placeholder").addClass("hidden");
    }

    fetch("get_places/", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": getCookie("csrftoken"),
        },
        body: JSON.stringify({
            lat: currentLat,
            lng: currentLon,
            type: type,
            range: 100000  // you can increase to 5000 if needed
        }),
    })
    .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.error || `Unable to load nearby ${type}s.`);
        }
        return data;
    })
    .then((data) => {
        if (data?.amenities?.length > 0) {
        if (mode === "list") {
            $(".cards, #pagination").removeClass("hidden");
        }
        data.amenities.forEach((place) => {
            const lat = place.latitude;
            const lon = place.longitude;
            
            const formattedPlace = {
                mongo_id: place.mongo_id,
                title: place.title,
                type: type,
                lat: place.latitude,
                lon: place.longitude,
                latitude: place.latitude,
                longitude: place.longitude,
                address: place.address,
                phone: place.phone_number,
                phone_number: place.phone_number,
                email: place.email || "",
                rating: place.rating || 0,
                reviews: place.reviews || 0,
                website: place.website,
                imageUrl: place.imageUrl || "",
                services: place.services || [],
                opening_hours: place.opening_hours || {},
                record_date: place.record_date || null,
                tags: place.tags || {}
            };

            allFetchedPlaces.push(formattedPlace);

            if (mode === "map" && typeof lat === "number" && typeof lon === "number") {

                const marker = L.marker([lat, lon], {
                    icon: icons[type],
                }).addTo(map);

                // Directly open the right-side details panel
                marker.on("click", function (e) {
                    L.DomEvent.stopPropagation(e);

                    showOverview({
                        ...formattedPlace,
                        latitude: lat,
                        longitude: lon,
                        phone_number: place.phone_number,
                        email: place.email || "",
                        imageUrl: place.imageUrl || "",
                        services: place.services || []
                    });
                });

                activeMarkers.push(marker);
            }
        });

        if (mode === "list") {
                    renderListView(allFetchedPlaces);
                }
        } else {
            if (mode === "list") {
                $(".cards").empty().addClass("hidden");
                $("#pagination").empty().addClass("hidden");
                $(".placeholder").removeClass("hidden").text(`No ${type}s found nearby.`);
            } else {
                toastr.error(`No ${type}s found nearby.`);
            }
        }
    })
    .catch((err) => {
        console.error("Fetch error:", err);
        toastr.error(err.message || `Failed to load nearby ${type}s.`);
        $(".cards, #pagination").addClass('hidden');
        $(".placeholder").removeClass('hidden').text(`No ${type}s found nearby.`);
    });
}

// Handles pagination logic and UI for displaying a limited number of place cards per page
function setupPagination() {
    const cardsPerPage = 6;
    const cards = $(".places-card");
    const totalCards = cards.length;
    const totalPages = Math.ceil(totalCards / cardsPerPage);
    let currentPage = 1;

    if (totalPages <= 1) {
        $("#pagination").html(""); // clear pagination
        cards.show(); // show all cards
        return;
    }

    function renderPagination() {
        let paginationHTML = `
        <div class="flex items-center gap-4">
            <p class="bg-white px-3 py-1 rounded text-light-gray1 text-sm cursor-pointer" id="prev">Previous</p>
    `;
        
        paginationHTML += pageButton(1);

        if (currentPage <= 3) {
            for (let i = 2; i <= Math.min(4, totalPages - 1); i++) {
                paginationHTML += pageButton(i);
            }
            if (totalPages > 5) {
                paginationHTML += `<span>...</span>`;
                paginationHTML += pageButton(totalPages);
            }
        } 
        else if (currentPage > 3 && currentPage < totalPages - 2) {
            paginationHTML += `<span>...</span>`;
            for (let i = currentPage - 1; i <= currentPage + 1; i++) {
                paginationHTML += pageButton(i);
            }
            paginationHTML += `<span>...</span>`;
            paginationHTML += pageButton(totalPages);
        }
        else {
            paginationHTML += `<span>...</span>`;
            for (let i = totalPages - 3; i < totalPages; i++) {
                paginationHTML += pageButton(i);
            }
            paginationHTML += pageButton(totalPages);
        }

        paginationHTML += `<p class="bg-white px-3 py-1 rounded text-light-gray1 text-sm cursor-pointer" id="next">Next</p></div>`;
        $("#pagination").html(paginationHTML);

        $(`#pagination button[data-page='${currentPage}']`)
            .addClass("font-semibold")
            .css({ "background-color": bgColor, "color": "white" });
    }

    function pageButton(page) {
        return `<button 
            data-page="${page}" 
            class="px-3 py-1.5 rounded-lg text-sm bg-pagination text-jet-black"
        >${page}</button>`;
    }

    function showPage(page) {
        cards.hide();
        const start = (page - 1) * cardsPerPage;
        const end = start + cardsPerPage;
        cards.slice(start, end).show();
        renderPagination();
    }

    // Events
    $("#pagination")
    .off("click.pagination")
    .on("click.pagination", "button", function () {
        currentPage = $(this).data("page");
        showPage(currentPage);
    })

    .on("click.pagination", "#prev", function () {
        if (currentPage > 1) {
            currentPage--;
            showPage(currentPage);
        }
    })

    .on("click.pagination", "#next", function () {
        if (currentPage < totalPages) {
            currentPage++;
            showPage(currentPage);
        }
    });

    showPage(currentPage);
}

    // Generate star rating HTML with half stars and review count
function generateStars(rating, reviews) {
    rating = parseFloat(rating);
    if (isNaN(rating)) {
        $('#rating-stars').html('<span class="text-red-500">Invalid rating</span>');
        return;
    }

    const fullStar = '<span class="material-symbols-outlined material-filled text-star-yellow">star</span>';
    const halfStar = '<span class="material-symbols-outlined material-filled text-star-yellow">star_half</span>';
    const emptyStar = '<span class="material-symbols-outlined text-star-yellow">star</span>';

    let html = `${rating.toFixed(1)} `;

    const fullStars = Math.floor(rating);
    const hasHalfStar = rating - fullStars >= 0.25 && rating - fullStars < 0.75;
    const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0);

    html += fullStar.repeat(fullStars);
    if (hasHalfStar) html += halfStar;
    html += emptyStar.repeat(emptyStars);

    html += ` <span class="text-dark-gray text-14-nr">(${reviews})</span>`;
    return html;
}

    let bookmarkedPlaceIds = new Set();

    // Pre-populate bookmarkedPlaceIds from server on load
    fetch("save_location/", {
        method: "GET",
        headers: { "X-CSRFToken": getCookie("csrftoken") }
    })
    .then(res => res.json())
    .then(data => {
        if (data && data.saved && Array.isArray(data.saved)) {
            data.saved.forEach(p => {
                if (p && p.mongo_id) {
                    bookmarkedPlaceIds.add(String(p.mongo_id));
                }
            });
            $(".bookmark-fill").each(function() {
                const id = String($(this).data("id"));
                if (id && bookmarkedPlaceIds.has(id)) {
                    $(this).addClass(`material-filled text-${selectedColor}`);
                }
            });
        }
    })
    .catch(err => console.debug("Bookmark preload note:", err));

    // Renders a list of place cards dynamically into the view with relevant info and actions
    function renderListView(places, showingSavedLocations = false) {
        const listContainer = $(".cards");
        listContainer.attr("data-showing-saved-locations", String(showingSavedLocations));
        listContainer.empty();
        $("#pagination").removeClass('hidden');

        places.forEach(place => {
            const isBookmarked = bookmarkedPlaceIds.has(place.mongo_id);
            const phoneNumber = String(place.phone || place.phone_number || "").trim();
            const dialablePhone = getDialablePhoneNumber(phoneNumber);
            const callAction = dialablePhone
                ? `<a href="tel:${dialablePhone}" class="flex flex-col items-center text-dark-gray text-16-nr"><span class="material-symbols-outlined material-filled">call</span>Call</a>`
                : `<span class="flex flex-col items-center text-gray-400 text-16-nr cursor-not-allowed" aria-disabled="true" title="No valid phone number available"><span class="material-symbols-outlined material-filled">call</span>Call unavailable</span>`;
            const card = `
                <div class="places-card">
                    <div>
                        <img class="rounded-t-[10px]" src="/static/images/hospital.svg" alt="${place.title}" loading="lazy" />
                    </div>
                    <div class="px-4 py-5 space-y-3">
                        <div class="flex items-center justify-between">
                            <h1 class="text-24-fs truncate">${place.title}</h1>
                            <span class="material-symbols-outlined bookmark-fill cursor-pointer ${isBookmarked ? 'material-filled text-' + selectedColor : ''}" data-id="${place.mongo_id}" data-type="${place.type}">
                                bookmark
                            </span>
                        </div>
                        <p class="flex items-center gap-1 text-dark-gray text-14-nr">
                            ${generateStars(place.rating, place.reviews)}
                        </p>
                        <p class="text-dark-gray text-16-nr">${place.type}</p>
                        <div class="flex flex-col gap-1">
                            <p class="text-medium-gray text-16-nr line-clamp-2" style="display: -webkit-box;-webkit-line-clamp: 2;-webkit-box-orient: vertical;overflow: hidden;">${place.address || "No address provided"}</p>
                            <p class="text-medium-gray text-16-nr">${dialablePhone ? phoneNumber : "Phone number unavailable"}</p>
                        </div>
                        <div class="flex items-center justify-around gap-5">
                            <button 
                                class="list-direction-btn flex flex-col items-center text-dark-gray text-16-nr"
                                data-lat="${place.lat}"
                                data-lon="${place.lon}"
                                data-id="${place.mongo_id}">
                                <span class="material-symbols-outlined material-filled">directions</span>
                                Direction
                            </button>
                            ${callAction}
                            <button
                                class="list-share-btn flex flex-col items-center text-dark-gray text-16-nr"
                                data-id="${place.mongo_id}"
                            >
                                <span class="material-symbols-outlined material-filled">share</span>
                                Share
                            </button>
                        </div>
                    </div>
                </div>
            `;
            listContainer.append(card);
        });

        $('.placeholder').addClass('hidden');
        $('.cards').removeClass('hidden');

        setupPagination();
        
    }
    // ==========================================
    // LIST VIEW → SHARE
    // ==========================================

    $(document).on("click", ".list-share-btn", function (e) {

        e.stopPropagation();

        const mongoId = String($(this).data("id"));

        const place = allFetchedPlaces.find(
            p => String(p.mongo_id) === mongoId
        );

        if (!place) {
            toastr.error("Could not find this location.");
            return;
        }

        sharePlace(place);
    });
    // ==========================================
    // LIST VIEW → DIRECTIONS
    // ==========================================

    $(document).on("click", ".list-direction-btn", function (e) {

        e.stopPropagation();

        const lat = parseFloat($(this).data("lat"));
        const lon = parseFloat($(this).data("lon"));
        const mongoId = $(this).data("id");

        // Find the actual place object
        const place = allFetchedPlaces.find(
            p => String(p.mongo_id) === String(mongoId)
        );

        if (!place) {
            toastr.error("Could not find selected place.");
            return;
        }

        recordPlaceVisit(place);

        // Switch to Map View
        $('.view-toggle').prop('checked', true).trigger('change');

        // Wait for Map View to become visible
        setTimeout(() => {

            // Make sure Leaflet recalculates its size
            if (map) {
                map.invalidateSize();
            }

            // Show route + right-side directions panel
            showDirections(lat, lon, place);

        }, 600);
    });

    // Attach click handlers to map buttons to fetch and display places by category.
    $(".map-search-btn:contains('Hospital')").on("click", function () {
        fetchPlaces("hospital", this, "map");
    });
    $(".map-search-btn:contains('Doctor')").on("click", function () {
        fetchPlaces("doctor", this, "map");
    });
    $(".map-search-btn:contains('Pharmacy')").on("click", function () {
        fetchPlaces("pharmacy", this, "map");
    });
    $(".map-search-btn:contains('Lab')").on("click", function () {
        fetchPlaces("lab", this, "map");
    });

    // Handles filtering of places by type on button click and updates the UI accordingly
    $('.cards').addClass('hidden');
    $('.list-search-btn').on('click', function () {
        $(".list-search-btn").removeClass(function(index, className) {
        return (className.match(/(^|\s)bg-\S+/g) || []).join(' ');
        });
        $(".list-search-btn, .list-saved-btn").removeAttr("style");
        $(this).css('background-color', bgColor);
        $(this).css('color', 'white');
        $('.placeholder').addClass('hidden');
        const type = $(this).data('type');
        fetchPlaces(type, this, "list");   
    });

    // Highlight clicked saved list button and reset styles on other buttons.
    $('.list-saved-btn').on('click', function () {
        $(".list-search-btn, .list-saved-btn").removeAttr("style");
        $(this).css('background-color', bgColor);
        $(this).css('color', 'white');
    });

    /****** Handles the full map interaction: searching places, showing suggestions and overviews, displaying route directions with step details, switching transport modes, and filtering results using dropdowns.********/

    // Handles rendering and displaying place suggestions in the search dropdown.
    const $searchBox = $(".map-view input[type='text']");
    const $suggestionBox = $("<div class='mt-14 overflow-y-auto scroll' style='max-height:73vh;'></div>").hide();
    $(".suggestion").append($suggestionBox);

    function renderSuggestions(places) {
        $suggestionBox.empty();
        places.forEach(place => {
            const $item = createPlaceItem(place);
            $suggestionBox.append($item);
        });
        $suggestionBox.show();
    }

// Renders step-by-step route instructions with time and distance in a styled layout.
    function renderSteps(steps) {
        const container = document.querySelector(".route-steps");
        if (!container) {
            console.warn("renderSteps: .route-steps not found in DOM.");
            return;
        }

        const html = (Array.isArray(steps) ? steps : []).map((s, index) => `
            <div data-navigation-step="${index}" class="navigation-step flex items-start justify-between gap-2">
                <div class="border-l-2 pl-1 border-${selectedColor}">
                    <span class="material-symbols-outlined text-${selectedColor}">two_wheeler</span>
                </div>
                <div class="flex flex-col">
                    <span class="font-medium text-sm">${s.instruction || "Continue along the route"}</span>
                </div>
                <div class="flex flex-col text-right">
                    <span class="text-${selectedColor} font-semibold text-nowrap">${Math.ceil((Number(s.time) || 0) / 60)} min</span>
                    <div class="text-xs text-nowrap">${(Number(s.length) || 0).toFixed(1)} km</div>
                </div>
            </div>
        `).join("");

        container.innerHTML = html || '<p class="text-sm text-gray-500">Turn-by-turn instructions are unavailable for this route.</p>';
    }

    // Returns dynamic CSS classes for transport mode buttons based on the current selection.
    let currentMode = "auto";
    function getModeButtonClass(mode) {
        return `tab-button mode-btn cursor-pointer text-sm px-4 py-2 focus:outline-none hover:text-${selectedColor} flex flex-col ${currentMode === mode ? `active text-${selectedColor}` : ''}`;
    }

    // Fetches and shows routes with mode toggle and interactive map directions.
    function showDirections(lat, lon, place = null) {
    lat = Number(lat);
    lon = Number(lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) ||
        !Number.isFinite(Number(currentLat)) || !Number.isFinite(Number(currentLon))) {
        toastr.error("Valid start and destination coordinates are required for directions.");
        return;
    }
    if (!map) {
        toastr.error("The map is not ready yet. Please try again.");
        return;
    }

    stopNavigation();
    lastLat = lat; lastLon = lon; lastPlace = place;
    activeRouteCoordinates = [];
    activeRouteSteps = [];

    // Clear old routes
    if (window.routeLines && window.routeLines.length) {
        window.routeLines.forEach(l => map.removeLayer(l));
    }
    window.routeLines = [];

    map.setView([lat, lon], Math.max(map.getZoom(), 14));
    if (window.destinationMarker) {
        map.removeLayer(window.destinationMarker);
    }
    const destinationPopup = document.createElement("div");
    const destinationTitle = document.createElement("strong");
    destinationTitle.textContent = place?.title || place?.name || "Selected location";
    destinationPopup.append(destinationTitle);
    if (place?.address) {
        destinationPopup.append(
            document.createElement("br"),
            document.createTextNode(place.address)
        );
    }
    window.destinationMarker = L.marker([lat, lon])
        .setIcon(getDestinationIcon())
        .addTo(map)
        .bindPopup(destinationPopup)
        .openPopup();

    const startLat = currentLat;
    const startLng = currentLon;
    const payload = {
        start_lat: startLat,
        start_lng: startLng,
        end_lat: lat,
        end_lng: lon,
        mode: currentMode,
        alternatives: { target_count: 3 }
    };

    fetch("get_routes/", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": getCookie("csrftoken")
        },
        body: JSON.stringify(payload)
        })
        .then(res => {
            if (!res.ok) throw new Error("Server returned error status: " + res.status);
            return res.json();
        })
        .then(data => {
            // console.log("========== VALHALLA ROUTE RESPONSE ==========");
            // console.log(JSON.stringify(data, null, 2));
            // console.log("==============================================");
            const routes = Array.isArray(data.routes) ? data.routes : [];
            if (!routes.length) {
                activeRouteCoordinates = [];
                activeRouteSteps = [];
                toastr.info("No routes found.");
                return;
            }
            console.log("Routes fetched:", routes);
            activeRouteCoordinates = routes[0].coordinates || [];
            activeRouteSteps = routes[0].steps || [];
            activeNavigationStepIndex = -1;

            routes.forEach((r, idx) => {
                const coords = r.coordinates.map(c => [c[0], c[1]]);
                    const line = L.polyline(coords, {
                        color: idx === 0 ? bgColor : "#aaa",
                        weight: idx === 0 ? 6 : 4,
                        opacity: idx === 0 ? 0.8 : 0.4
                    }).addTo(map);
                    window.routeLines.push(line);
                });

            map.fitBounds(window.routeLines[0].getBounds());

            const isBookmarked = Boolean(place && place.mongo_id && bookmarkedPlaceIds.has(String(place.mongo_id)));
            // Directions HTML
            const routeDistance = Number(routes[0].distance) || 0;
            const routeDuration = Number(routes[0].duration) || 0;
            const destinationName = place?.title || place?.name || "Selected location";
            const startName = document.getElementById("location-text")?.textContent?.trim() || "Your Location";
            const directionsHtml = `
                <div class="px-4 py-3 suggestion-detail">
                <div class="h-32 w-full bg-cover bg-center"
                    style="background-image: url('${place?.imageUrl || "/static/images/hospital.svg"}')"></div>
                <div class="flex flex-col gap-2 mt-2">
                    <div class="flex justify-between">
                    <p class="text-xl font-bold">${destinationName}</p>
                    <span class="material-symbols-outlined bookmark-fill cursor-pointer ${isBookmarked ? 'material-filled text-' + selectedColor : ''}"
                        data-id="${place?.mongo_id}" data-type="${place?.type?.toLowerCase()}">
                        ${place?.isBookmarked ? "bookmark" : "bookmark_add"}
                    </span>
                    </div>
                    <p class="text-sm">${place?.address || ""}</p>
                    <p class="text-sm">${place?.phone || place?.phone_number || ""}</p>
                    <p class="flex gap-2 items-center">
                        <span class="text-xl text-star-orange">
                            ${'★'.repeat(Math.floor(place?.rating || 0))}${'☆'.repeat(5 - Math.floor(place?.rating || 0))}
                        </span>
                        <span class="text-sm">(${place?.rating?.toFixed(1) || "0.0"}) • ${place?.reviews || 0} reviews</span>
                    </p>
                </div>

                <!-- Tabs -->
                    <div class="flex my-5 justify-between">
                        <button class="${getModeButtonClass('auto')}" data-tab="car" data-mode="auto">
                            <span class="material-symbols-outlined !font-semibold">directions_car</span>Car
                        </button>
                        <button class="${getModeButtonClass('bicycle')}" data-tab="bike" data-mode="bicycle">
                            <span class="material-symbols-outlined !font-semibold">two_wheeler</span>Bike
                        </button>
                        <button class="${getModeButtonClass('pedestrian')}" data-tab="walk" data-mode="pedestrian">
                            <span class="material-symbols-outlined !font-semibold">directions_walk</span>Walking
                        </button>
                    </div>

                <!-- Tab content -->
                <div class="tab-content" id="best">
                    <div class="flex items-center justify-between">
                        <div class="flex flex-col items-center justify-center">
                        <span class="material-symbols-outlined text-${selectedColor}">my_location</span>
                        <hr class="h-4 border border-dashed w-0"/>
                        <span class="material-symbols-outlined text-${selectedColor}">arrow_downward</span>
                        <hr class="h-4 border border-dashed w-0"/>
                        <span class="material-symbols-outlined text-${selectedColor}">flag</span>
                        </div>
                        <div class="flex flex-col items-center gap-3">
                        <input type="text" value="${startName}" aria-label="Starting location" readonly class="${selectedColor === 'dark-blue' ? 'text-white placeholder:text-white' : ''} backdrop-blur-[20px] shadow-[4px_4px_10px_2px_#00000026] text-sm px-3 py-1.5 rounded-md w-full border-none focus:outline-none focus:ring-0" style="background-color: ${bgColor}A6;"/>
                        <input type="text" value="${destinationName}" aria-label="Destination" readonly class="${selectedColor === 'dark-blue' ? 'text-white placeholder:text-white' : ''} backdrop-blur-[20px] shadow-[4px_4px_10px_2px_#00000026] text-sm px-3 py-1.5 rounded-md w-full border-none focus:outline-none focus:ring-0" style="background-color: ${bgColor}A6;" />
                        </div>
                    </div>

                    <div class="mt-3 p-3 rounded-lg border border-gray-300">

                        <p class="font-semibold text-sm mb-2">
                            Route Summary
                        </p>

                        <div class="flex justify-between">

                            <div>
                                <p class="text-xs text-gray-500">Total Distance</p>
                                <p class="font-semibold">
                                    ${routeDistance.toFixed(2)} km
                                </p>
                            </div>

                            <div>
                                <p class="text-xs text-gray-500">Total Time</p>
                                <p class="font-semibold">
                                    ${Math.ceil(routeDuration / 60)} min
                                </p>
                            </div>

                        </div>

                    </div>

                    <div class="flex gap-2 mt-4">
                        <button type="button" class="start-navigation flex-1 rounded-md bg-[#007BFF] px-3 py-2 text-sm font-semibold text-white hover:bg-[#0069d9]">
                            Start Navigation
                        </button>
                        <button type="button" class="cancel-navigation flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm font-semibold hover:bg-gray-100">
                            Cancel
                        </button>
                    </div>
                    <div id="navigation-guidance" class="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-gray-800" role="status" aria-live="polite">
                        Start navigation to receive live turn-by-turn guidance.
                    </div>

                    <button type="button" class="share-directions flex gap-2 items-center justify-center py-5 w-full">
                        <span class="material-symbols-outlined !text-lg">share</span>
                        Share directions
                    </button>

                    <div class="flex flex-col gap-4 route-steps">
                    </div>
                    </div>
                </div>
            `;
            
            // Update DOM and THEN call renderSteps
            $suggestionBox.fadeOut(100, () => {
                $suggestionBox.html(directionsHtml).fadeIn(150, () => {
                        renderSteps(routes[0].steps);
                    });
            });

            // Set route option buttons
                const altHtml = routes.map((r, i) => `
                    <div class="route-option ${i === 0 ? 'selected' : ''}" data-idx="${i}">
                        <span>${(r.distance).toFixed(1)} km</span>
                        <span>${Math.ceil(r.duration/60)} min</span>
                    </div>
                `).join("");
            $(".route-options").html(altHtml);

            // On route option click
            $(document).off("click.routeOption", ".route-option").on("click.routeOption", ".route-option", function() {
                const i = $(this).data("idx");
                stopNavigation();
                activeRouteCoordinates = routes[i].coordinates || [];
                activeRouteSteps = routes[i].steps || [];
                activeNavigationStepIndex = -1;
                window.routeLines.forEach((ln, j) => {
                        ln.setStyle({ color: j === i ? bgColor : "#aaa", weight: j === i ? 6 : 4, opacity: j === i ? 0.8 : 0.4 });
                        $(".route-option").eq(j).toggleClass("selected", j === i);
                    });
                map.fitBounds(window.routeLines[i].getBounds());
                renderSteps(routes[i].steps);
            });

        })
        .catch(err => {
            console.error("Routing error:", err);
            toastr.error(err.message || "Routing failed.");
        });
    

    }

        $(document).off("click.mode", ".mode-btn").on("click.mode", ".mode-btn", function () {
            currentMode = $(this).data("mode");
            $(".mode-btn").removeClass("active");
            $(this).addClass("active");
            showDirections(lastLat, lastLon, lastPlace);
        });

        $(document).off("click.startNavigation", ".start-navigation").on("click.startNavigation", ".start-navigation", function () {
            if (geoWatchId !== null) {
                stopNavigation();
                return;
            }
            startNavigation();
        });

        $(document).off("click.cancelNavigation", ".cancel-navigation").on("click.cancelNavigation", ".cancel-navigation", function () {
            const destination = lastPlace;
            stopNavigation();
            if (window.routeLines) {
                window.routeLines.forEach(line => map.removeLayer(line));
                window.routeLines = [];
            }
            if (window.destinationMarker) {
                map.removeLayer(window.destinationMarker);
                window.destinationMarker = null;
            }
            $(".route-options").empty();
            if (destination) {
                showOverview(destination);
            } else {
                $suggestionBox.empty().hide();
            }
        });

        $(document).off("click.shareDirections", ".share-directions").on("click.shareDirections", ".share-directions", function () {
            const engine = currentMode === "bicycle" ? "fossgis_osrm_bike" :
                currentMode === "pedestrian" ? "fossgis_osrm_foot" : "fossgis_osrm_car";
            const route = `${currentLat},${currentLon};${lastLat},${lastLon}`;
            const url = `https://www.openstreetmap.org/directions?engine=${engine}&route=${encodeURIComponent(route)}`;
            const title = lastPlace?.title || lastPlace?.name || "Healthcare location";
            const shareData = { title: `Directions to ${title}`, text: `Route to ${title}`, url };

            if (navigator.share) {
                navigator.share(shareData).catch(err => {
                    if (err.name !== "AbortError") {
                        console.error("Sharing directions failed:", err);
                        toastr.error("Could not share directions.");
                    }
                });
            } else if (navigator.clipboard) {
                navigator.clipboard.writeText(url)
                    .then(() => toastr.success("Directions link copied."))
                    .catch(err => {
                        console.error("Copying directions failed:", err);
                        toastr.error("Could not copy directions link.");
                    });
            } else {
                toastr.info("Sharing is not supported in this browser.");
            }
        });

// Handles search input for places and shows suggestions based on user input
    function createPlaceItem(place) {
        const lat = place.latitude;
        const lon = place.longitude;
        const phoneNumber = String(place.phone_number || "").trim();
        const dialablePhone = getDialablePhoneNumber(phoneNumber);
        const callAction = dialablePhone
            ? `<a href="tel:${dialablePhone}" title="Call" class="flex flex-col gap-2 text-xs cursor-pointer"><span class='material-symbols-outlined material-filled !text-xl !font-semibold'>call</span><span>Call</span></a>`
            : `<span title="No valid phone number available" aria-disabled="true" class="flex flex-col gap-2 text-xs text-gray-400 cursor-not-allowed"><span class='material-symbols-outlined material-filled !text-xl !font-semibold'>call</span><span>Call unavailable</span></span>`;
        const rating = typeof place.rating === 'number' ? place.rating : parseFloat(place.rating) || 0;
        const reviews = typeof place.reviews === 'number' ? place.reviews : parseInt(place.reviews) || 0;
        const stars = '★'.repeat(Math.floor(rating)) + '☆'.repeat(5 - Math.floor(rating));

        const $item = $(`
            <div class="px-4 py-3 border-b border-${selectedColor} last:border-b-0 cursor-pointer transition-all hover:bg-opacity-10">
                <div class="flex flex-col gap-2">
                <p class="text-lg font-semibold">${place.title}</p>
                <p class="flex gap-2 items-center">
                    <span class="text-xl text-star-orange">${stars}</span>
                    <span class="text-sm">(${rating.toFixed(1)}) • ${reviews} reviews</span>
                </p>
                <p>${place.type}</p>
                <p class="text-sm">${place.address}</p>
                <p class="text-sm">${dialablePhone ? phoneNumber : "Phone number unavailable"}</p>
                <p class="text-sm">${place.email}</p>
                </div>
                <div class="ml-4 flex justify-between mt-2">
                <button class="flex flex-col gap-2 text-xs cursor-pointer" data-lat="${lat}" data-lon="${lon}">
                    <span class='material-symbols-outlined material-filled !text-xl !font-semibold'>directions</span><span>Directions</span>
                </button>
                ${callAction}
                <button
                    class="place-share-btn flex flex-col gap-2 text-xs cursor-pointer"
                >
                    <span class='material-symbols-outlined material-filled !text-xl !font-semibold'>
                        share
                    </span>
                    <span>Share</span>
                </button>
                </div>
            </div>
        `);

        $item.find("button:contains('Directions')").on("click", function (e) {
            e.stopPropagation();
            recordPlaceVisit(place);
            showDirections(lat, lon, place);
            });

        $item.on("click", function (event) {
            if ($(event.target).closest("a").length) return;
            showOverview(place);
        });

        return $item;
    }

    function recordPlaceVisit(place) {
        if (!place || !place.mongo_id || !place.type) return;

        fetch("search_history/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": getCookie("csrftoken")
            },
            body: JSON.stringify({
                mongo_id: place.mongo_id,
                type: place.type
            })
        })
        .then(async (res) => {
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to save search history.");
            return data;
        })
        .catch(err => {
            console.error("Searching History error:", err);
        });
    }

    function getOpeningHoursEntries(openingHours) {
        if (typeof openingHours === "string" && openingHours.trim()) {
            return [["Opening hours", openingHours.trim()]];
        }
        if (Array.isArray(openingHours)) {
            return openingHours.map((item, index) => {
                if (item && typeof item === "object") {
                    return [item.day || item.name || `Hours ${index + 1}`, item.hours || item.value || item.open || "Not provided"];
                }
                return [`Hours ${index + 1}`, item];
            });
        }
        if (openingHours && typeof openingHours === "object") {
            const entries = Object.entries(openingHours)
                .filter(([key, value]) => !["open_now", "is_open", "status"].includes(key.toLowerCase()) && value != null && String(value).trim())
                .map(([key, value]) => [key, typeof value === "object" ? (value.hours || value.open || value.value || "Not provided") : value]);
            return entries.length ? entries : [["Opening hours", "Not provided"]];
        }
        return [["Opening hours", "Not provided"]];
    }

    // Displays detailed place overview with tabs and map focus.
    function showOverview(place) {
        const lat = Number(place.latitude ?? place.lat);
        const lon = Number(place.longitude ?? place.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
            toastr.error("This location does not have valid map coordinates.");
            return;
        }
        const name = place.title || place.name || "Healthcare Location";
        const rating = typeof place.rating === 'number' ? place.rating : parseFloat(place.rating) || 0;
        const reviews = typeof place.reviews === 'number' ? place.reviews : parseInt(place.reviews) || 0;
        const stars = '★'.repeat(Math.floor(rating)) + '☆'.repeat(5 - Math.floor(rating));
        const services = getSuggestionServices(place);
        const openingHours = getOpeningHoursEntries(place.opening_hours);
        const phoneNumber = String(place.phone_number || place.phone || "").trim();
        const dialablePhone = getDialablePhoneNumber(phoneNumber);
        const callAction = dialablePhone
            ? `<a href="tel:${dialablePhone}" title="Call" class="flex flex-col gap-2 text-xs cursor-pointer"><span class='material-symbols-outlined material-filled !text-xl !font-semibold'>call</span><span>Call</span></a>`
            : `<span title="No valid phone number available" aria-disabled="true" class="flex flex-col gap-2 text-xs text-gray-400 cursor-not-allowed"><span class='material-symbols-outlined material-filled !text-xl !font-semibold'>call</span><span>Call unavailable</span></span>`;
        recordPlaceVisit(place);

            const overviewHtml = `
                <div class="px-4 py-3 suggestion-detail">
                <div class="h-32 w-full bg-cover bg-center" style="background-image: url('${place.imageUrl || "/static/images/hospital.svg"}')"></div>
                <div class="flex flex-col gap-2 mt-2">
                    <div class="flex justify-between">
                    <p class="text-xl font-bold">${name}</p>
                    <span class="material-symbols-outlined bookmark-fill cursor-pointer ${bookmarkedPlaceIds.has(String(place.mongo_id)) ? 'material-filled text-' + selectedColor : ''}" data-id="${place.mongo_id}" data-type="${place.type}">bookmark</span>
                    </div>
                    ${place.address ? `<p class="text-sm">${place.address}</p>` : ""}
                    ${dialablePhone ? `<p class="text-sm">${phoneNumber}</p>` : '<p class="text-sm">Phone number unavailable</p>'}
                    <p class="flex gap-2 items-center">
                        <span class="text-xl text-star-orange">${stars}</span>
                        <span class="text-sm">(${rating.toFixed(1)}) • ${reviews} reviews</span>
                    </p>
                </div>
                <!-- Tabs -->
                <div class="flex mb-3">
                    <button class="tab-button cursor-pointer text-sm px-4 py-2 focus:outline-none border-b-2 border-transparent hover:!border-${selectedColor}" style="border-color: ${bgColor}; color: ${bgColor};" data-tab="overview">Overview</button>
                    <button class="tab-button cursor-pointer text-sm px-4 py-2 focus:outline-none border-b-2 border-transparent hover:!border-${selectedColor}" data-tab="timings">Timings</button>
                </div>
                <div class="tab-content" id="overview">
                    <div class="ml-4 flex justify-between mt-2">
                    <button class="flex flex-col gap-2 text-xs cursor-pointer overviewDirections" data-lat="${lat}" data-lon="${lon}">
                            <span class='material-symbols-outlined material-filled !text-xl !font-semibold'>directions</span><span>Directions</span>
                    </button>
                    ${callAction}
                    <button class="flex flex-col gap-2 text-xs cursor-pointer overviewShare">
                        <span class='material-symbols-outlined material-filled !text-xl !font-semibold'>share</span><span>Share</span>
                    </button>
                    </div>
                    <div class="flex flex-col gap-2 text-sm mt-4">
                    <p class="flex gap-2"><span class="material-symbols-outlined text-${selectedColor}">location_on</span>${place.address || "N/A"}</p>
                        <p class="flex gap-2"><span class="material-symbols-outlined text-${selectedColor}">call</span>${dialablePhone ? phoneNumber : "Phone number unavailable"}</p>
                        <p class="flex gap-2"><span class="material-symbols-outlined text-${selectedColor}">mail</span>${place.email || "N/A"}</p>
                        <p class="text-base font-semibold">Services</p>
                        ${services.length ? services.map(service => `<p>${service}</p>`).join('') : '<p>No service information available.</p>'}
                    </div>
                </div>
                <div class="tab-content hidden" id="timings">
                    <p class="font-semibold">Opening hours</p>
                    <ul class="text-sm flex flex-col gap-2 mt-2">
                        ${openingHours.map(([day, hours]) => `<li class="flex justify-between">${day} <span>${hours}</span></li>`).join('')}
                    </ul>
                </div>
                </div>
            `;

            $searchBox.val(name);
            $suggestionBox.fadeOut(100, () => {
            $suggestionBox.html(overviewHtml).fadeIn(150);
        });

        map.setView([lat, lon], 17);
        L.popup().setLatLng([lat, lon]).setContent(`<strong>${name}</strong><br>${place.address || ""}`).openOn(map);

        // Tab handler
        $suggestionBox.off('click', '.tab-button').on('click', '.tab-button', function () {
            const tab = $(this).data('tab');
            $suggestionBox.find('.tab-button').removeAttr("style");
                $(this).css({ 'border-color': bgColor, 'color': bgColor });
                $suggestionBox.find('.tab-content').addClass('hidden');
                $suggestionBox.find(`#${tab}`).removeClass('hidden');
            });

            $suggestionBox.off("click", ".overviewDirections").on("click", ".overviewDirections", function (e) {
                e.stopPropagation();
                showDirections(lat, lon, place);
            });
            $suggestionBox.off("click", ".overviewShare").on("click", ".overviewShare", function (e) {
                e.stopPropagation();
                sharePlace(place);
            });

        }

    function getSuggestionServices(place) {
        const raw = place.services || place.available_services || place.medical_services ||
            place.service_types || place.service_type || place.specialties || place.specialities ||
            place.specialty || place.speciality || place.service || place.tags?.services || [];
        const values = Array.isArray(raw) ? raw : String(raw || "").split(/[;,]/);
        return [...new Set(values.map((item) => {
            if (item && typeof item === "object") return item.name || item.title || item.label || "";
            return String(item || "").trim();
        }).filter(Boolean))];
    }

    function getSuggestionOpenState(place) {
        const hours = place.opening_hours;
        const raw = place.is_open ?? place.open_now ?? place.is_open_now ?? place.currently_open ?? place.open ??
            place.open_status ?? (hours && typeof hours === "object" ? (hours.open_now ?? hours.is_open) : null) ?? place.status;
        if (typeof raw === "boolean") return raw;
        const value = String(raw || "").trim().toLowerCase();
        if (["open", "opened", "true", "1"].includes(value)) return true;
        if (["closed", "close", "false", "0"].includes(value)) return false;
        const hoursText = typeof hours === "string" ? hours.trim().toLowerCase() : "";
        if (hoursText === "open" || hoursText.includes("open 24 hours")) return true;
        if (hoursText === "closed") return false;
        return null;
    }

    function applySuggestionFilters(openSubmenu = "") {
        let results = searchSuggestionPlaces.filter((place) => {
            const services = getSuggestionServices(place).map((name) => name.toLowerCase());
            return nearbySuggestionServices.size === 0 || [...nearbySuggestionServices].some((selected) => services.includes(selected.toLowerCase()));
        });

        results.sort((a, b) => {
            if (nearbySuggestionSort === "open" || nearbySuggestionSort === "closed") {
                const openFirst = nearbySuggestionSort === "open";
                const aOpen = getSuggestionOpenState(a);
                const bOpen = getSuggestionOpenState(b);
                const aRank = aOpen === null ? 2 : (aOpen === openFirst ? 0 : 1);
                const bRank = bOpen === null ? 2 : (bOpen === openFirst ? 0 : 1);
                if (aRank !== bRank) return aRank - bRank;
            }
            const aDistance = Number(a.distance);
            const bDistance = Number(b.distance);
            if (Number.isFinite(aDistance) && Number.isFinite(bDistance) && aDistance !== bDistance) return aDistance - bDistance;
            return 0;
        });

        renderSuggestions(results);
        if (!results.length) {
            $suggestionBox.append('<p class="px-4 py-3 text-sm text-slate-500">No nearby results match these filters.</p>');
        }
        addFilterDropdown(openSubmenu);
    }

    // Render the two-level sort and services menu for the current search results.
    function addFilterDropdown(openSubmenu = "") {
        const escapeHtml = (value) => $("<div>").text(value).html().replace(/"/g, "&quot;").replace(/'/g, "&#39;");
        const placeSubmenu = (anchor, $menu) => {
            const rect = anchor.getBoundingClientRect();
            const width = $menu.outerWidth();
            const left = rect.right + width < window.innerWidth ? rect.right : Math.max(8, rect.left - width);
            const height = $menu.outerHeight();
            const top = Math.max(8, Math.min(rect.top, window.innerHeight - height - 8));
            $menu.css({ position: "fixed", top: `${top}px`, left: `${left}px`, right: "auto", zIndex: 10000 });
        };
        const serviceOptions = [...new Set([
            "Ambulance Service", "Dental Services", "Cancer", "Emergency Care",
            ...searchSuggestionPlaces.flatMap(getSuggestionServices),
        ])].sort((a, b) => a.localeCompare(b));
        const sortOptions = [["open", "Open"], ["closed", "Closed"], ["distance", "Distance"]];
        const sortMarkup = sortOptions.map(([value, label]) => `
            <button type="button" class="nearby-sort flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-slate-50" data-sort="${value}">
                <span class="material-symbols-outlined text-base ${nearbySuggestionSort === value ? "text-blue-600" : "text-slate-300"}">check</span><span>${label}</span>
            </button>`).join("");
        const serviceMarkup = serviceOptions.length ? serviceOptions.map((service) => {
            const label = escapeHtml(service);
            const selected = nearbySuggestionServices.has(service);
            return `<button type="button" class="nearby-service flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-slate-50" data-service="${label}">
                <span class="material-symbols-outlined text-base ${selected ? "text-blue-600" : "text-slate-300"}">check</span><span>${label}</span>
            </button>`;
        }).join("") : '<p class="px-2 py-1.5 text-sm text-slate-400">No services available</p>';

        $suggestionBox.find(".nearby-filter-header").remove();
        $(".nearby-filter-portal").remove();
        $suggestionBox.prepend(`
            <div class="nearby-filter-header relative flex justify-between border-b border-${selectedColor} p-2">
                <span class="font-semibold">Suggestions</span>
                <div class="relative">
                    <button type="button" aria-label="Filter suggestions" class="nearby-search-filter-toggle material-symbols-outlined cursor-pointer">swap_vert</button>
                    <div class="nearby-search-filter-menu absolute right-0 z-50 mt-2 hidden w-32 rounded bg-white p-1 text-slate-600 shadow-lg">
                        <div class="relative"><button type="button" class="nearby-search-filter-item w-full px-2 py-1.5 text-left text-sm hover:bg-slate-50" data-submenu="sort">Sort by</button>
                            <div class="nearby-search-sort-menu absolute left-full top-0 z-50 ml-1 hidden w-40 rounded bg-white p-1 shadow-lg">${sortMarkup}</div>
                        </div>
                        <div class="relative"><button type="button" class="nearby-search-filter-item w-full px-2 py-1.5 text-left text-sm hover:bg-slate-50" data-submenu="services">Services</button>
                            <div class="nearby-search-service-menu absolute left-full top-0 z-50 ml-1 hidden w-48 rounded bg-white p-1 shadow-lg">${serviceMarkup}</div>
                        </div>
                    </div>
                </div>
            </div>`);

        $suggestionBox.off("click.nearbyFilters");
        $suggestionBox.on("click.nearbyFilters", ".nearby-search-filter-toggle", function (event) {
            event.stopPropagation();
            $(this).siblings(".nearby-search-filter-menu").toggleClass("hidden");
        });
        $suggestionBox.on("click.nearbyFilters", ".nearby-search-filter-item", function (event) {
            event.stopPropagation();
            const submenu = $(this).data("submenu");
            $suggestionBox.find(".nearby-search-sort-menu, .nearby-search-service-menu").addClass("hidden");
            const $menu = $suggestionBox.find(submenu === "sort" ? ".nearby-search-sort-menu" : ".nearby-search-service-menu");
            $menu.appendTo(document.body).addClass("nearby-filter-portal").removeClass("hidden");
            placeSubmenu(this, $menu);
        });
        $(document).off("click.nearbyFiltersResult");
        $(document).on("click.nearbyFiltersResult", ".nearby-sort", function (event) {
            event.stopPropagation();
            nearbySuggestionSort = String($(this).data("sort"));
            applySuggestionFilters("sort");
        });
        $(document).on("click.nearbyFiltersResult", ".nearby-service", function (event) {
            event.stopPropagation();
            const service = String($(this).data("service"));
            if (nearbySuggestionServices.has(service)) nearbySuggestionServices.delete(service);
            else nearbySuggestionServices.add(service);
            applySuggestionFilters("services");
        });
        $(document).off("click.nearbyFiltersOutside").on("click.nearbyFiltersOutside", function (event) {
            if (!$(event.target).closest(".nearby-filter-header, .nearby-filter-portal").length) {
                $suggestionBox.find(".nearby-search-filter-menu").addClass("hidden");
                $(".nearby-filter-portal").remove();
            }
        });

        if (openSubmenu) {
            $suggestionBox.find(".nearby-search-filter-menu").removeClass("hidden");
            const $menu = $suggestionBox.find(openSubmenu === "sort" ? ".nearby-search-sort-menu" : ".nearby-search-service-menu");
            const $anchor = $suggestionBox.find(`.nearby-search-filter-item[data-submenu="${openSubmenu}"]`).first();
            if ($anchor.length) {
                $menu.appendTo(document.body).addClass("nearby-filter-portal").removeClass("hidden");
                placeSubmenu($anchor[0], $menu);
            }
        }
    }

    function switchNearbyToList() {
        $(".view-toggle").prop("checked", false);
        $(".map-view").fadeOut(200, function () { $(".listview").fadeIn(300); });
    }

    // Global variables for map and routing
    const $bookmarkIcon = $(".bookmark-icon");
    const $historyIcon = $(".history-icon");
    const $closeIcon = $(".close-icon");

    // Search input handler: fetch and show suggestions
    $searchBox.on("input", function () {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            const query = $(this).val().toLowerCase();
            $suggestionBox.empty();

            if (!query) {
                $bookmarkIcon.removeClass("!hidden");
                $historyIcon.removeClass("!hidden");
                $closeIcon.addClass("!hidden");
                $(".map-search").removeAttr("style");
                $(".map-search,.search,.close-icon").removeClass("text-white");
                $(".map-search").removeClass("placeholder:text-white");
                $suggestionBox.hide();
                return;
            }

            if (!Number.isFinite(Number(currentLat)) || !Number.isFinite(Number(currentLon))) {
                $suggestionBox.html("<p class='p-2'>Waiting for your location...</p>").show();
                return;
            }

            // Cancel previous request
            if (searchAbortController) {
                searchAbortController.abort();
            }
            searchAbortController = new AbortController();

            $bookmarkIcon.addClass("!hidden");
            $historyIcon.addClass("!hidden");
            $closeIcon.removeClass("!hidden");
            $(".map-search").addClass("placeholder:text-white");
            $(".map-search,.search,.close-icon").addClass("text-white");
            $(".map-search").css('background-color', bgColor);

            fetch("search/", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": getCookie("csrftoken"),
                },
                signal: searchAbortController.signal,
                body: JSON.stringify({
                    q: query,
                    lat: currentLat,
                    lng: currentLon
                })
            })
            .then(async res => {
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Search service is unavailable.");
                return data;
            })
            .then(data => {
                $suggestionBox.empty();
                const matches = data.results || [];
                const places = data.places || [];

                if (!matches.length && !places.length) {
                    $suggestionBox.html("<p class='p-2'>No Suggestion Found...</p>").show();
                    return;
                }

                searchSuggestionPlaces = matches;
                nearbySuggestionSort = "distance";
                nearbySuggestionServices.clear();
                renderSuggestions(matches);
                addFilterDropdown();
            })
            .catch(err => {
                if (err.name === "AbortError") return; // Ignore aborted
                console.error("Search error:", err);
                $suggestionBox.html("<p class='p-2'>Search is temporarily unavailable.</p>").show();
                toastr.error(err.message || "Failed to fetch search results.");
            });
        }, 300); // adjust debounce delay as needed
    });

    // ==========================================
    // LIST VIEW SEARCH
    // ==========================================

    const $listSearchBox = $(".listview input[type='text']");

    let listSearchAbortController = null;
    let listSearchDebounceTimer = null;

    $listSearchBox.on("input", function () {

        clearTimeout(listSearchDebounceTimer);

        const query = $(this).val().trim().toLowerCase();

        if (!query) {
            // If search is cleared, show the currently loaded places again
            if (allFetchedPlaces.length) {
                renderListView(allFetchedPlaces);
            }
            return;
        }

        if (!Number.isFinite(Number(currentLat)) || !Number.isFinite(Number(currentLon))) {
            toastr.info("Waiting for your location before searching.");
            return;
        }

        listSearchDebounceTimer = setTimeout(() => {

            // Cancel previous request
            if (listSearchAbortController) {
                listSearchAbortController.abort();
            }

            listSearchAbortController = new AbortController();

            fetch("search/", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": getCookie("csrftoken"),
                },
                signal: listSearchAbortController.signal,
                body: JSON.stringify({
                    q: query,
                    lat: currentLat,
                    lng: currentLon
                })
            })
            .then(async res => {
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Search service is unavailable.");
                return data;
            })
            .then(data => {

                const matches = data.results || [];

                if (!matches.length) {
                    $(".cards").empty();
                    $("#pagination").html("");
                    $(".placeholder")
                        .removeClass("hidden")
                        .text("No results found.");
                    return;
                }

                $(".placeholder").addClass("hidden");

                // Convert search API format to list-card format
                const places = matches.map(place => ({
                    mongo_id: place.mongo_id,
                    title: place.title,
                    type: place.type,
                    lat: place.latitude,
                    lon: place.longitude,
                    latitude: place.latitude,
                    longitude: place.longitude,
                    address: place.address,
                    phone: place.phone_number,
                    phone_number: place.phone_number,
                    email: place.email || "",
                    rating: place.rating || 0,
                    reviews: place.reviews || 0,
                    website: place.website || "",
                    record_date: place.record_date || null,
                    tags: place.tags || {}
                }));

                allFetchedPlaces = places;

                renderListView(places);
            })
            .catch(err => {

                if (err.name === "AbortError") {
                    return;
                }

                console.error("List search error:", err);

                toastr.error(err.message || "Failed to fetch search results.");
            });

        }, 300);
    });
    // Clear search input and hide suggestions on close icon click    
    $closeIcon.on("click", function () {
        $searchBox.val("").trigger("input");
        $suggestionBox.hide();
    });

    // Toggle main filter dropdown, hiding others
    $(document).on('click', '.filterToggle', function (e) {
        e.stopPropagation();
        const $dropdown = $(this).siblings('.filterDropdown');
        $('.filterDropdown').not($dropdown).hide();
        $dropdown.toggle();
        $dropdown.find('.absolute').hide(); 
    });

    const $providerDateDropdown = $(".listview .dropdown").has(".datepicker-container").first();
    const $providerDatePicker = $providerDateDropdown.find(".datepicker-inline").first();
    const $providerDateContainer = $providerDateDropdown.find(".datepicker-container").first();
    let providerDateStart = "";
    let providerDateEnd = "";

    function applyProviderDateRange(startDate, endDate) {
        if (!allFetchedPlaces.length) {
            $(".placeholder").removeClass("hidden").text("Select provider results before applying a date filter.");
            return;
        }

        const filteredPlaces = allFetchedPlaces.filter(place => {
            if (!place.record_date) return false;
            const recordDate = new Date(place.record_date);
            return Number.isFinite(recordDate.getTime()) &&
                recordDate >= startDate && recordDate <= endDate;
        });

        if (!filteredPlaces.length) {
            $(".cards").empty().addClass("hidden");
            $("#pagination").empty().addClass("hidden");
            $(".placeholder").removeClass("hidden").text("No provider records match the selected date range.");
            return;
        }

        $(".placeholder").addClass("hidden");
        const showingSavedLocations = $(".cards").attr("data-showing-saved-locations") === "true";
        renderListView(filteredPlaces, showingSavedLocations);
    }

    function openProviderDatePicker() {
        if (!$providerDatePicker.length || !$.fn.datepicker) {
            toastr.error("The date picker is unavailable.");
            return;
        }

        providerDateStart = "";
        providerDateEnd = "";
        if (!$providerDatePicker.hasClass("hasDatepicker")) {
            $providerDatePicker.datepicker();
        }
        $providerDatePicker.datepicker("option", "dateFormat", "yy-mm-dd");
        $providerDatePicker.datepicker("option", "minDate", null);
        $providerDatePicker.datepicker("option", "onSelect", function (dateText) {
            if (!providerDateStart || providerDateEnd) {
                providerDateStart = dateText;
                providerDateEnd = "";
                $providerDatePicker.datepicker("option", "minDate", dateText);
                toastr.info("Select an end date.");
                return;
            }

            providerDateEnd = dateText;
            if (providerDateStart > providerDateEnd) {
                [providerDateStart, providerDateEnd] = [providerDateEnd, providerDateStart];
            }
            $providerDatePicker.datepicker("option", "minDate", null);
            $providerDateContainer.addClass("hidden").hide();
            $providerDateDropdown.find(".filterDropdown").hide();
            applyProviderDateRange(
                new Date(`${providerDateStart}T00:00:00`),
                new Date(`${providerDateEnd}T23:59:59.999`)
            );
        });
        $providerDateDropdown.find(".filterDropdown").hide();
        $providerDateContainer.removeClass("hidden").show();
    }

    $(".listview .filterToggle").off("click").on("click.mapsDateFilter", function (event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const $menu = $(this).siblings(".filterDropdown");
        const shouldOpen = !$menu.is(":visible");
        $(".listview .filterDropdown").not($menu).hide().addClass("hidden");
        $providerDateContainer.addClass("hidden").hide();
        if (shouldOpen) $menu.removeClass("hidden").show();
        else $menu.addClass("hidden").hide();
    });
    $(".listview .calendar-icon").off("click").on("click.mapsDateFilter", function (event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        openProviderDatePicker();
    });

    $providerDateDropdown.find(".filterDropdown > div").off("click").on("click.mapsDateFilter", function (event) {
            event.preventDefault();
            event.stopImmediatePropagation();
            if ($(event.target).closest(".calendar-icon").length) return;

            const label = $(this).text().trim().toLowerCase();
            if (label.includes("custom")) {
                openProviderDatePicker();
                return;
            }

            const endDate = new Date();
            const startDate = new Date(endDate);
            if (label.includes("week")) startDate.setDate(startDate.getDate() - 7);
            else if (label.includes("month")) startDate.setMonth(startDate.getMonth() - 1);
            else if (label.includes("year")) startDate.setFullYear(startDate.getFullYear() - 1);
            else return;

            $providerDateDropdown.find(".filterDropdown").hide();
            $providerDateContainer.addClass("hidden").hide();
            applyProviderDateRange(startDate, endDate);
        });

    // Toggle nested filter menus, hiding others
    $(document).on('click', '.filterItem', function (e) {
        e.stopPropagation();
        const target = $($(this).data('target'));
        $('.filterDropdown .absolute').not(target).hide(); 
        target.toggle();
    });

    // Hide suggestion box when clicking outside map view
    $(document).on("click", function (e) {
        if (!$(e.target).closest(".map-view").length) {
            $suggestionBox.hide();
        }
    });

/****** Manage fetching, displaying, and updating saved locations and search history with interactive UI.******/

    // Display filtered place suggestions with remove option and interaction handlers.
function showFilteredSuggestions(title, filterFn) {
    const filteredPlaces = allFetchedPlaces.filter(filterFn);
    $suggestionBox.empty();
        $(".map-search").css('background-color', bgColor);
    $bookmarkIcon.addClass("!hidden");
    $historyIcon.addClass("!hidden");
    $closeIcon.removeClass("!hidden");
    $(".map-search,.search,.close-icon").addClass("text-white");
    $(".map-search").addClass("placeholder:text-white");

    $suggestionBox.append(`
        <div class='flex justify-between items-center p-2 border-b border-${selectedColor}'>
          <span>${title}</span>
          <button type="button" class="nearby-see-all flex gap-1 items-center cursor-pointer" aria-label="See all ${title}">
            See All<span class="material-symbols-outlined">keyboard_arrow_right</span>
          </button>
        </div>
    `);

    if (!filteredPlaces.length) {
        $suggestionBox.append('<p class="px-4 py-3 text-sm text-slate-500">No locations found.</p>');
    }

    filteredPlaces.forEach(place => {
        const avgRating = place.rating;
        const stars = avgRating
        ? '★'.repeat(Math.floor(avgRating)) + '☆'.repeat(5 - Math.floor(avgRating))
        : '★★★☆☆';
        const $item = $(`<div class="px-4 py-3 border-b border-${selectedColor} cursor-pointer transition-all hover:bg-opacity-10">
        <div class="flex flex-col gap-2">
            <p class="text-lg font-semibold">${place.title}</p>
            <p class="flex gap-2 items-center"><span class="text-xl text-star-orange">${stars + ` (${avgRating})`}</span></p>
            <p class="text-sm">${place.address || "Unknown address"}</p>
        </div>
        <span class="material-symbols-outlined text-red-500 cursor-pointer remove-icon" title="Remove">delete</span>
        </div>`);
        $item.on("click", function () {
            showOverview(place);
        });
        $item.find(".remove-icon").on("click", function (e) {
            e.stopPropagation();
            const payload = {
                mongo_id: place.mongo_id,
                amenity_type: place.type
            };
            const endpoint = place.isHistory ? "remove_search_history/" : "remove_saved_location/";
            fetch(endpoint, {
                method: "POST",
                headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": getCookie("csrftoken")
                },
                body: JSON.stringify(payload)
            })
            .then(async res => {
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || data.message || "Could not remove the item.");
                toastr.success(data.message || "Removed successfully.");
                $item.remove();
                if (place.isHistory) {
                    searchHistory = searchHistory.filter(recent => String(recent.mongo_id) !== String(place.mongo_id));
                } else {
                    bookmarkedPlaceIds.delete(String(place.mongo_id));
                    savedPlaces = savedPlaces.filter(saved => String(saved.mongo_id) !== String(place.mongo_id));
                }
                allFetchedPlaces = allFetchedPlaces.filter(item => String(item.mongo_id) !== String(place.mongo_id));
            })
            .catch(err => {
                console.error("Removal error:", err);
                toastr.error(err.message || "Could not remove the item.");
            });
        });
        $suggestionBox.append($item);
    });
    $suggestionBox.off("click.nearbySeeAll", ".nearby-see-all").on("click.nearbySeeAll", ".nearby-see-all", function (e) {
        e.stopPropagation();
        allFetchedPlaces = [...filteredPlaces];
        renderListView(filteredPlaces);
        $suggestionBox.hide();
        switchNearbyToList();
    });
    $suggestionBox.show();
}

// Fetch saved locations on bookmark icon click, update global state, and render based on current view.


$(".bookmark-icon").on("click", function (e) {
    e.stopPropagation();
    fetch("save_location/", {
        method: "GET",
        headers: { "X-CSRFToken": getCookie("csrftoken") }
    })
    .then(res => res.json())
    .then(data => {
        const saved = data.saved || [];
        const places = saved.map(p => ({
            mongo_id: p.mongo_id,
            title: p.title,
            lat: Number(p.latitude),
            lon: Number(p.longitude),
            latitude: Number(p.latitude),
            longitude: Number(p.longitude),
            address: p.address,
            phone: p.phone_number,
            phone_number: p.phone_number,
            email: p.email || "",
            reviews: p.reviews || 0,
            rating: p.rating || 0,
            type: p.type,
            opening_hours: p.opening_hours || {},
            services: p.services || [],
            record_date: p.record_date || null,
            tags: p.tags || {},
            isBookmarked: true
        }));
        
        // Store it globally
        savedPlaces = places;
        bookmarkedPlaceIds = new Set(places.map(p => p.mongo_id));
            allFetchedPlaces = [...places];        
            const view = $(this).data("view") || "map";
            if (view === "list") {
                renderListView(places, true);
            }
            else {
                showFilteredSuggestions("Saved Locations", place =>
                    places.find(p => p.lat === place.lat && p.lon === place.lon)
                );
            }
    })
    .catch(err => {
        console.error("Error fetching saved:", err);
        toastr.error("Could not fetch saved locations.");
    });
});

// ==========================================
// RECENT SEARCH HISTORY
// Works for BOTH Map View and List View
// ==========================================

$(document)
    .off("click.recentHistory", ".history-icon")
    .on("click.recentHistory", ".history-icon", function (e) {

        e.preventDefault();
        e.stopPropagation();

        const $button = $(this);

        // Map button normally has no data-view,
        // List button has data-view="list"
        const view = String($button.data("view") || "map").toLowerCase();

        console.log("========== RECENT HISTORY ==========");
        console.log("View:", view);
        console.log("Button:", this);
        console.log("====================================");

        fetch("search_history/", {
            method: "GET",
            headers: {
                "X-CSRFToken": getCookie("csrftoken")
            }
        })
        .then(res => {
            if (!res.ok) {
                throw new Error(
                    `History request failed: ${res.status}`
                );
            }

            return res.json();
        })
        .then(data => {

            console.log("Recent history response:", data);

            const history = data.clicked_results || [];

            const places = history.map(p => ({
                mongo_id: p.mongo_id,
                title: p.title,

                // Keep both formats because different
                // functions use different property names
                lat: Number(p.latitude),
                lon: Number(p.longitude),

                latitude: Number(p.latitude),
                longitude: Number(p.longitude),

                address: p.address || "",
                phone: p.phone_number || "",

                phone_number: p.phone_number || "",
                email: p.email || "",

                reviews: Number(p.reviews || 0),
                rating: Number(p.rating || 0),

                type: p.type || "",
                opening_hours: p.opening_hours || {},
                services: p.services || [],
                record_date: p.record_date || null,
                tags: p.tags || {},
                isHistory: true
            }));

            // Store globally
            searchHistory = places;
            allFetchedPlaces = [...places];

            console.log("History places:", places);

            // ==========================================
            // LIST VIEW
            // ==========================================

            if (view === "list") {

                // Highlight Recent button
                $(".list-search-btn, .list-saved-btn")
                    .removeAttr("style");

                $button.css({
                    "background-color": bgColor,
                    "color": "white"
                });

                $(".placeholder").addClass("hidden");

                if (!places.length) {

                    $(".cards").empty();
                    $("#pagination").html("");

                    $(".placeholder")
                        .removeClass("hidden")
                        .text("No recent searches found.");

                    return;
                }

                renderListView(places);

                return;
            }

            // ==========================================
            // MAP VIEW
            // ==========================================

            if (!places.length) {

                $suggestionBox
                    .html(`
                        <div class="p-4 text-center text-gray-500">
                            No recent searches found.
                        </div>
                    `)
                    .show();

                return;
            }

            // Make sure map search UI is visible
            $(".map-search").css(
                "background-color",
                bgColor
            );

            $bookmarkIcon.addClass("!hidden");
            $historyIcon.addClass("!hidden");
            $closeIcon.removeClass("!hidden");

            $(".map-search,.search,.close-icon")
                .addClass("text-white");

            $(".map-search")
                .addClass("placeholder:text-white");

            // Render recent locations in map suggestion panel
            showFilteredSuggestions(
                "Recent Locations",
                function (place) {
                    return places.find(
                        p =>
                            Number(p.lat) === Number(place.lat) &&
                            Number(p.lon) === Number(place.lon)
                    );
                }
            );

        })
        .catch(err => {

            console.error(
                "Error fetching recent history:",
                err
            );

            toastr.error(
                "Could not fetch recent searches."
            );
        });
    });

    // Handle bookmark toggle: save location on click and update UI with feedback.
    $(document).on("click", ".bookmark-fill", function (event) {
        event.preventDefault();
        event.stopPropagation();

        const $btn = $(this);
        const mongo_id = $btn.data("id");
        const type = String($btn.data("type") || "").toLowerCase();
        if (!mongo_id || !type) return;

        const isBookmarked = bookmarkedPlaceIds.has(String(mongo_id)) || $btn.hasClass("material-filled");
        const endpoint = isBookmarked ? "remove_saved_location/" : "save_location/";
        const payload = isBookmarked
            ? { mongo_id: String(mongo_id), amenity_type: type }
            : { mongo_id: String(mongo_id), type };

        fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": getCookie("csrftoken")
            },
            body: JSON.stringify(payload)
        })
            .then(async (res) => {
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || data.message || "Could not update bookmark.");
                return data;
            })
            .then(data => {
                if (isBookmarked) {
                    bookmarkedPlaceIds.delete(String(mongo_id));
                    $btn.removeClass(`material-filled text-${selectedColor}`).text("bookmark_add");
                    $(`.bookmark-fill[data-id="${mongo_id}"]`).removeClass(`material-filled text-${selectedColor}`).text("bookmark_add");

                    savedPlaces = savedPlaces.filter(place => String(place.mongo_id) !== String(mongo_id));
                    allFetchedPlaces = allFetchedPlaces.filter(place => String(place.mongo_id) !== String(mongo_id));
                    if ($(".cards").attr("data-showing-saved-locations") === "true") {
                        $btn.closest(".places-card").remove();
                    }
                    toastr.success("Removed from bookmarks.");
                } else {
                    bookmarkedPlaceIds.add(String(mongo_id));
                    $btn.text("bookmark").addClass(`material-filled text-${selectedColor}`);
                    $(`.bookmark-fill[data-id="${mongo_id}"]`).text("bookmark").addClass(`material-filled text-${selectedColor}`);
                    toastr.success("Saved to bookmarks!");
                }
            })
            .catch(err => {
                console.error("Bookmarking error", err);
                toastr.error(err.message || "Could not update bookmark.");
        });
    });
});
