// Hotel Booking modal: "Services → Hotel Booking → Book now"
(function () {
    'use strict';

    // Seneler, sanaýjylar we WhatsApp: booking-utils.js (WhatsApp belgisi hem şol ýerde)
    var U = window.GMBooking;
    if (!U) return;

    // Şäherler, oteller we olaryň suratlary admin paneldäki "Hyzmatlar" bölüminden dolandyrylýar.
    // Sahypa bilen bile gelýär: <script type="application/json" id="hbCatalog">
    //   [{ name, hotels: [{ name, stars, note, photos: ['/image/hotels/....webp', ...] }] }]
    var CITIES = readCatalog();

    function readCatalog() {
        var el = document.getElementById('hbCatalog');
        try {
            var data = JSON.parse(el ? el.textContent : '[]');
            return Array.isArray(data) ? data : [];
        } catch (err) {
            return [];
        }
    }

    var HELP_OPTION = { name: 'Help me choose', note: 'Our manager will suggest options', help: true };

    var CAMERA_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
        '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>' +
        '<circle cx="12" cy="13" r="4"/></svg>';

    var overlay = document.getElementById('hotelBookingOverlay');
    if (!overlay) return;

    var form = document.getElementById('hotelBookingForm');
    var citiesBox = document.getElementById('hbCities');
    var hotelsBox = document.getElementById('hbHotels');
    var checkin = document.getElementById('hbCheckin');
    var checkout = document.getElementById('hbCheckout');
    var nightsEl = document.getElementById('hbNights');
    var lastFocus = null;

    // ---------- Şäherler we otellar ----------
    function renderCities() {
        // Admin entek şäher goşmadyk bolsa: şäher saýlawy gizlenýär, diňe "Help me choose" galýar
        if (!CITIES.length) {
            citiesBox.closest('fieldset').hidden = true;
            renderHotels({ name: '', hotels: [] });
            return;
        }
        CITIES.forEach(function (city, i) {
            var label = document.createElement('label');
            label.className = 'hb-chip';
            var input = document.createElement('input');
            input.type = 'radio';
            input.name = 'city';
            input.value = city.name;
            input.checked = i === 0;
            input.addEventListener('change', function () { renderHotels(city); });
            var span = document.createElement('span');
            span.textContent = city.name;
            label.appendChild(input);
            label.appendChild(span);
            citiesBox.appendChild(label);
        });
        renderHotels(CITIES[0]);
    }

    // Otel kartoçkasy: <label> oteli saýlaýar, ýanyndaky "Photos" düwmesi (surat bar bolsa) galereýany açýar.
    // Düwme label-iň daşynda – basylanda otel saýlanmaýar.
    function renderHotels(city) {
        hotelsBox.textContent = '';
        city.hotels.concat([HELP_OPTION]).forEach(function (hotel, i) {
            var photos = Array.isArray(hotel.photos) ? hotel.photos : [];

            var card = document.createElement('div');
            card.className = 'hb-hotel' + (hotel.help ? ' hb-hotel--help' : '');

            var label = document.createElement('label');
            label.className = 'hb-hotel-main';

            var input = document.createElement('input');
            input.type = 'radio';
            input.name = 'hotel';
            input.value = hotel.name;
            input.checked = i === 0;
            if (hotel.stars) input.dataset.stars = hotel.stars;

            var icon = document.createElement('span');
            icon.className = 'hb-hotel-icon';
            icon.setAttribute('aria-hidden', 'true');
            if (photos.length) {
                var thumb = document.createElement('img');
                thumb.src = photos[0];
                thumb.alt = '';
                thumb.loading = 'lazy';
                thumb.decoding = 'async';
                icon.appendChild(thumb);
            } else {
                icon.textContent = hotel.help ? '💬' : '🏨';
            }

            var body = document.createElement('span');
            body.className = 'hb-hotel-body';

            var name = document.createElement('span');
            name.className = 'hb-hotel-name';
            name.textContent = hotel.name;
            body.appendChild(name);

            if (hotel.stars) {
                var stars = document.createElement('span');
                stars.className = 'hb-hotel-stars';
                stars.textContent = '★'.repeat(hotel.stars);
                stars.setAttribute('aria-label', hotel.stars + ' stars');
                body.appendChild(stars);
            }

            if (hotel.note) {
                var note = document.createElement('span');
                note.className = 'hb-hotel-note';
                note.textContent = hotel.note;
                body.appendChild(note);
            }

            label.appendChild(input);
            label.appendChild(icon);
            label.appendChild(body);
            card.appendChild(label);

            if (photos.length) {
                var photosBtn = document.createElement('button');
                photosBtn.type = 'button';
                photosBtn.className = 'hb-hotel-photos';
                photosBtn.setAttribute('aria-label', 'View photos of ' + hotel.name + ' (' + photos.length + ')');
                photosBtn.title = 'View photos';
                photosBtn.innerHTML = CAMERA_ICON;
                var photosCount = document.createElement('span');
                photosCount.textContent = photos.length;
                photosBtn.appendChild(photosCount);
                photosBtn.addEventListener('click', function () {
                    openGallery(hotel.name, photos, photosBtn);
                });
                card.appendChild(photosBtn);
            }

            hotelsBox.appendChild(card);
        });
    }

    // ---------- Oteliň suratlary (galereýa) ----------
    // Penjiräniň üstünde açylýar: ←/→ (ýa-da barmak bilen süýşürmek) – indiki/öňki surat, Esc – ýapmak.
    var gallery = document.getElementById('hbGallery');
    var galleryImg = gallery.querySelector('.hb-gallery-img');
    var galleryTitle = gallery.querySelector('.hb-gallery-title');
    var galleryCount = gallery.querySelector('.hb-gallery-count');
    var galleryStage = gallery.querySelector('.hb-gallery-stage');
    var galleryThumbs = gallery.querySelector('.hb-gallery-thumbs');
    var galleryState = { name: '', photos: [], index: 0, opener: null };

    function isGalleryOpen() {
        return !gallery.hidden;
    }

    function showPhoto(index) {
        var photos = galleryState.photos;
        var n = photos.length;
        if (!n) return;
        var i = ((index % n) + n) % n;
        galleryState.index = i;

        if (galleryImg.getAttribute('src') !== photos[i]) {
            galleryImg.classList.add('is-loading');
            galleryImg.src = photos[i];
        }
        galleryImg.alt = galleryState.name + ' — photo ' + (i + 1) + ' of ' + n;
        galleryCount.textContent = n > 1 ? (i + 1) + ' / ' + n : '';

        Array.prototype.forEach.call(galleryThumbs.children, function (thumb, j) {
            var current = j === i;
            thumb.classList.toggle('is-current', current);
            if (current) {
                thumb.setAttribute('aria-current', 'true');
                // Saýlanan kiçi suraty zolagyň ortasyna getir (sahypanyň özüni aýlamazdan)
                galleryThumbs.scrollTo({
                    left: thumb.offsetLeft - (galleryThumbs.clientWidth - thumb.offsetWidth) / 2,
                    behavior: 'smooth'
                });
            } else {
                thumb.removeAttribute('aria-current');
            }
        });

        // Goňşy suratlary öňünden ýükle – geçende garaşmaly bolmasyn
        if (n > 1) {
            new Image().src = photos[(i + 1) % n];
            new Image().src = photos[(i - 1 + n) % n];
        }
    }

    galleryImg.addEventListener('load', function () { galleryImg.classList.remove('is-loading'); });
    galleryImg.addEventListener('error', function () { galleryImg.classList.remove('is-loading'); });

    function openGallery(name, photos, opener) {
        galleryState = { name: name, photos: photos, index: 0, opener: opener };
        galleryTitle.textContent = name;
        gallery.classList.toggle('hb-gallery--single', photos.length < 2);

        galleryThumbs.textContent = '';
        galleryThumbs.hidden = photos.length < 2;
        photos.forEach(function (url, j) {
            var thumb = document.createElement('button');
            thumb.type = 'button';
            thumb.className = 'hb-gallery-thumb';
            thumb.setAttribute('aria-label', 'Photo ' + (j + 1));
            var img = document.createElement('img');
            img.src = url;
            img.alt = '';
            img.loading = 'lazy';
            thumb.appendChild(img);
            thumb.addEventListener('click', function () { showPhoto(j); });
            galleryThumbs.appendChild(thumb);
        });

        // Arkadaky penjire fokus we klik almasyn (inert goldanmaýan brauzerde zyýany ýok)
        overlay.inert = true;
        gallery.hidden = false;
        void gallery.offsetWidth;
        gallery.classList.add('is-open');
        showPhoto(0);
        gallery.querySelector('.hb-gallery-close').focus();
    }

    function closeGallery() {
        gallery.classList.remove('is-open');
        gallery.hidden = true;
        overlay.inert = false;
        galleryImg.removeAttribute('src');
        galleryThumbs.textContent = '';
        if (galleryState.opener && galleryState.opener.focus) galleryState.opener.focus();
    }

    gallery.addEventListener('click', function (e) {
        // Suratyň daşyndaky boş meýdana basylanda hem ýapylýar
        if (e.target.closest('[data-hbg-close]') || e.target === galleryStage || e.target === gallery) {
            closeGallery();
            return;
        }
        var step = e.target.closest('[data-hbg-step]');
        if (step) showPhoto(galleryState.index + Number(step.dataset.hbgStep));
    });

    var touchStartX = null;
    galleryStage.addEventListener('touchstart', function (e) {
        touchStartX = e.touches.length === 1 ? e.touches[0].clientX : null;
    }, { passive: true });
    galleryStage.addEventListener('touchend', function (e) {
        if (touchStartX === null) return;
        var dx = e.changedTouches[0].clientX - touchStartX;
        touchStartX = null;
        if (Math.abs(dx) > 40 && galleryState.photos.length > 1) {
            showPhoto(galleryState.index + (dx < 0 ? 1 : -1));
        }
    });

    // ---------- Seneler ----------
    // GG.AA.ÝÝÝÝ ýazmak ýa-da senenamadan saýlamak (booking-utils.js → setupDateField).
    // Ýalňyşlyk diňe meýdança terk edilende ýa-da ugradylanda görkezilýär, ýazyp durka däl.
    var toISO = U.toISO;
    var formatDate = U.formatDate;
    var addDays = U.addDays;
    var startOfToday = U.startOfToday;
    var parseUserDate = U.parseUserDate;
    var setInvalid = U.setInvalid;

    var checkinField = U.setupDateField(checkin, updateDates);
    var checkoutField = U.setupDateField(checkout, updateDates);
    var dateErrorEl = document.getElementById('hbDateError');

    function getDates() {
        return { a: parseUserDate(checkin.value), b: parseUserDate(checkout.value) };
    }

    function nightsBetween(a, b) {
        if (!a || !b) return 0;
        return Math.round((b - a) / 86400000);
    }

    function updateDates() {
        var today = startOfToday();
        var dates = getDates();
        var a = dates.a;
        var b = dates.b;

        // Senenamany ýazylan sene bilen deňle we geçen günleri ýap
        checkinField.native.value = a ? toISO(a) : '';
        checkoutField.native.value = b ? toISO(b) : '';
        checkinField.native.min = toISO(today);
        checkoutField.native.min = toISO(addDays(a && a >= today ? a : today, 1));

        var inErr = '';
        if (checkin.value.trim() && !a) inErr = 'Check-in: enter the date as DD.MM.YYYY.';
        else if (a && a < today) inErr = 'Check-in date cannot be in the past.';

        var outErr = '';
        if (checkout.value.trim() && !b) outErr = 'Check-out: enter the date as DD.MM.YYYY.';
        else if (b && a && b <= a) outErr = 'Check-out must be after check-in.';
        else if (b && !a && b <= today) outErr = 'Check-out must be after today.';

        checkin.setCustomValidity(inErr);
        checkout.setCustomValidity(outErr);

        var showIn = inErr && checkinField.committed;
        var showOut = outErr && checkoutField.committed;
        setInvalid(checkin, showIn);
        setInvalid(checkout, showOut);
        if (showIn || showOut) {
            dateErrorEl.textContent = showIn ? inErr : outErr;
            dateErrorEl.hidden = false;
        } else {
            dateErrorEl.hidden = true;
        }

        var n = nightsBetween(a, b);
        if (n > 0 && !inErr && !outErr) {
            nightsEl.textContent = n + (n === 1 ? ' night' : ' nights');
            nightsEl.hidden = false;
        } else {
            nightsEl.hidden = true;
        }
    }

    // ---------- Sanaýjylar (Adults / Children) ----------
    form.querySelectorAll('.hb-stepper').forEach(function (stepper) {
        U.setupStepper(stepper);
    });

    // ---------- Aç / ýap ----------
    function openModal() {
        lastFocus = document.activeElement;
        updateDates();
        overlay.hidden = false;
        // Animasiýa işlär ýaly: reflow et, soň klasy goş
        void overlay.offsetWidth;
        overlay.classList.add('is-open');
        document.body.classList.add('hb-lock');
        var first = overlay.querySelector('.hb-close');
        if (first) first.focus();
    }

    function closeModal() {
        overlay.classList.remove('is-open');
        document.body.classList.remove('hb-lock');
        setTimeout(function () { overlay.hidden = true; }, 200);
        if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    document.querySelectorAll('[data-open-hotel-booking]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            openModal();
        });
    });

    overlay.addEventListener('click', function (e) {
        if (e.target === overlay || e.target.closest('[data-hb-close]')) closeModal();
    });

    document.addEventListener('keydown', function (e) {
        // Galereýa açyk bolsa düwmeler şoňa degişli: Esc diňe galereýany ýapýar
        if (isGalleryOpen()) {
            if (e.key === 'Escape') closeGallery();
            else if (e.key === 'ArrowLeft') showPhoto(galleryState.index - 1);
            else if (e.key === 'ArrowRight') showPhoto(galleryState.index + 1);
            return;
        }
        if (e.key === 'Escape' && !overlay.hidden) closeModal();
    });

    // ---------- Ugrat (WhatsApp) ----------
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        checkinField.committed = true;
        checkoutField.committed = true;
        updateDates();
        if (!form.reportValidity()) return;

        var dates = getDates();
        checkin.value = formatDate(dates.a);
        checkout.value = formatDate(dates.b);

        var city = form.querySelector('input[name="city"]:checked');
        var hotel = form.querySelector('input[name="hotel"]:checked');
        var hotelText = hotel ? hotel.value : 'Help me choose';
        if (hotel && hotel.dataset.stars) hotelText += ' (' + hotel.dataset.stars + '★)';

        function val(id) { return document.getElementById(id).value.trim(); }

        var n = nightsBetween(dates.a, dates.b);
        var adults = document.getElementById('hbAdults').textContent;
        var children = document.getElementById('hbChildren').textContent;
        var wishes = val('hbWishes');

        var lines = [
            '*Hotel Booking Request*',
            '',
            'City: ' + (city ? city.value : 'Not specified'),
            'Hotel: ' + hotelText,
            'Check-in: ' + checkin.value,
            'Check-out: ' + checkout.value + ' (' + n + (n === 1 ? ' night' : ' nights') + ')',
            'Guests: ' + adults + (adults === '1' ? ' adult' : ' adults') + ', ' +
                children + (children === '1' ? ' child' : ' children'),
            'Rooms: ' + val('hbRooms') + ' × ' + val('hbRoomType'),
            '',
            'Name: ' + val('hbName'),
            'Phone: ' + val('hbPhone'),
            'Email: ' + val('hbEmail')
        ];
        if (wishes) lines.push('Wishes: ' + wishes);

        U.openWhatsApp(lines);
    });

    renderCities();
})();
