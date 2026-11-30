// Transportation Services penjiresi: "Services → Transportation Services → Book now"
// Dört hyzmat (goýma): Escort vehicle, Car with driver, Group transport, Flights & trains.
// Haýyş WhatsApp arkaly ugradylýar. Seneler, sanaýjylar we WhatsApp: booking-utils.js
(function () {
    'use strict';

    var U = window.GMBooking;
    var overlay = document.getElementById('transportOverlay');
    if (!U || !overlay) return;

    // Car with driver: bir sedana we bir miniwena (Toyota Sienna) ýükleri bilen näçe syýahatçy sygýar
    var SEDAN_SEATS = 3;
    var MINIVAN_SEATS = 7;

    // Flights & trains: ähli ugurlar Aşgabatdan geçýär. Otly: bir demir ýoluň üstündäki iki şäheriň
    // arasynda göni otly bar (meselem Mary – Turkmenabat), beýlekilerde Aşgabatda otly çalyşmaly.
    // Şäher atlary views/partials/transport-booking.ejs-däki trCities bilen deň bolmaly.
    var HUB = 'Ashgabat';
    var TRAIN_LINES = [
        ['Ashgabat', 'Balkanabat', 'Turkmenbashi'],
        ['Ashgabat', 'Mary', 'Turkmenabat'],
        ['Ashgabat', 'Dashoguz']
    ];

    var form = document.getElementById('transportForm');
    var titleEl = document.getElementById('trTitle');
    var subtitleEl = document.getElementById('trSubtitle');
    var panels = {};
    form.querySelectorAll('.tr-panel').forEach(function (p) { panels[p.dataset.panel] = p; });
    var current = 'escort';
    var lastFocus = null;

    function $(id) { return document.getElementById(id); }
    function val(id) { return $(id).value.trim(); }
    function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

    function checked(name) {
        return form.querySelector('input[name="' + name + '"]:checked');
    }

    // Saýlanan çipiň ýazgysy (meselem "Airport or border transfer")
    function checkedLabel(name) {
        var input = checked(name);
        return input ? input.nextElementSibling.textContent.trim() : '';
    }

    // Gizlenen bölekler fieldset bolsa öçürilýär hem: içindäki "required" meýdançalar ugratmaga päsgel bermesin
    function toggle(el, on) {
        el.hidden = !on;
        if (el.tagName === 'FIELDSET') el.disabled = !on;
    }

    function stepper(id, onChange) {
        return U.setupStepper($(id).closest('.hb-stepper'), onChange);
    }

    // ---------- Goýmalar (hyzmatlar) ----------
    function selectService(key) {
        if (!panels[key]) return;
        current = key;
        Object.keys(panels).forEach(function (k) { toggle(panels[k], k === key); });
        titleEl.textContent = panels[key].dataset.title;
        subtitleEl.textContent = panels[key].dataset.subtitle;
        var radio = form.querySelector('input[name="service"][value="' + key + '"]');
        if (radio) radio.checked = true;
        vehiclesError(false);
        validateDates();
    }

    form.querySelectorAll('input[name="service"]').forEach(function (radio) {
        radio.addEventListener('change', function () { selectService(radio.value); });
    });

    // ---------- 1) Escort vehicle ----------
    var cars = stepper('trCars', onVehiclesChange);
    var motorhomes = stepper('trMotorhomes', onVehiclesChange);
    var motorcycles = stepper('trMotorcycles', onVehiclesChange);
    var escortTravellers = stepper('trEscortTravellers');

    function vehicleCount() {
        return cars() + motorhomes() + motorcycles();
    }

    function vehiclesError(show) {
        $('trVehiclesError').hidden = !show;
    }

    function onVehiclesChange() {
        $('trLuggageRow').hidden = motorcycles() === 0;
        if (vehicleCount() > 0) vehiclesError(false);
    }

    // ---------- 2) Car with driver ----------
    var carTravellers = stepper('trCarTravellers', updateCarVehicles);
    var suitcases = stepper('trSuitcases');
    var carTravellersMax = +$('trCarTravellers').closest('.hb-stepper').dataset.max;

    function carNeeds() {
        var n = carTravellers();
        return { n: n, sedans: Math.ceil(n / SEDAN_SEATS), minivans: Math.ceil(n / MINIVAN_SEATS) };
    }

    function minivanText(count) {
        return (count === 1 ? 'One minivan' : count + ' minivans') + ' (Toyota Sienna)';
    }

    // Syýahatçy sanyna görä: "2 sedans or 1 minivan (Toyota Sienna)." – bir sedan ýetýän bolsa saýlaw gizlenýär
    function updateCarVehicles() {
        var need = carNeeds();
        var choice = need.sedans > 1;
        $('trCarHint').textContent = choice
            ? plural(need.sedans, 'sedan', 'sedans') + ' or ' + plural(need.minivans, 'minivan', 'minivans') + ' (Toyota Sienna).'
            : '1 sedan.';
        $('trMinivanText').textContent = minivanText(need.minivans);
        toggle($('trVehicleField'), choice);
        $('trGroupHint').hidden = need.n < carTravellersMax;
    }

    function carVehicleText() {
        var need = carNeeds();
        if (need.sedans === 1) return '1 sedan';
        return checked('carVehicle').value === 'minivan'
            ? minivanText(need.minivans)
            : plural(need.sedans, 'sedan', 'sedans');
    }

    var CAR_PLACEHOLDERS = {
        transfer: ['Ashgabat airport', 'Hotel / city'],
        intercity: ['Ashgabat', 'Mary']
    };

    function updateCarTrip() {
        var trip = checked('carTrip').value;
        var cityTour = trip === 'citytour';
        toggle($('trCarPlaces'), !cityTour);
        toggle($('trCityTour'), cityTour);
        if (!cityTour) {
            $('trCarFrom').placeholder = CAR_PLACEHOLDERS[trip][0];
            $('trCarTo').placeholder = CAR_PLACEHOLDERS[trip][1];
        }
    }

    form.querySelectorAll('input[name="carTrip"]').forEach(function (radio) {
        radio.addEventListener('change', updateCarTrip);
    });

    // ---------- 3) Group transport ----------
    var groupSize = $('trGroupSize');

    function checkGroupSize() {
        var raw = groupSize.value.trim();
        var n = Number(raw);
        var min = +groupSize.min;
        var max = +groupSize.max;
        var msg = '';
        if (!raw) msg = 'Enter the number of people in your group.';
        else if (!Number.isInteger(n) || n < min) msg = 'Group transport is for ' + min + ' to ' + max + ' people. For smaller groups choose Car with driver.';
        else if (n > max) msg = 'Group transport is for ' + min + ' to ' + max + ' people.';
        groupSize.setCustomValidity(msg);
    }

    groupSize.addEventListener('input', checkGroupSize);

    $('trGroupDarvaza').addEventListener('change', function () {
        $('trGroupDarvazaInfo').hidden = !this.checked;
    });

    // ---------- 4) Flights & trains ----------
    var passengers = stepper('trFtPassengers');

    function isDirect(mode, from, to) {
        if (from === HUB || to === HUB) return true;
        if (mode !== 'train') return false;
        return TRAIN_LINES.some(function (line) {
            return line.indexOf(from) > -1 && line.indexOf(to) > -1;
        });
    }

    function updateFlight() {
        var mode = checked('ftMode').value;
        var from = $('trFtFrom').value;
        var to = $('trFtTo').value;
        var info = $('trFtInfo');
        var same = from === to;
        var train = mode === 'train';

        $('trFtTo').setCustomValidity(same ? 'Choose a different city.' : '');
        info.classList.toggle('tr-info--warn', same);
        if (same) {
            info.textContent = 'Departure and arrival cities are the same.';
        } else if (isDirect(mode, from, to)) {
            info.textContent = train ? 'Direct train.' : 'Direct flight.';
        } else {
            info.textContent = train ? 'No direct train: change in Ashgabat.' : 'No direct flight: connection via Ashgabat.';
        }

        toggle($('trFtReturnField'), checked('ftTrip').value === 'return');
        validateDates();
    }

    ['trFtFrom', 'trFtTo'].forEach(function (id) { $(id).addEventListener('change', updateFlight); });
    form.querySelectorAll('input[name="ftMode"], input[name="ftTrip"]').forEach(function (radio) {
        radio.addEventListener('change', updateFlight);
    });

    // ---------- Seneler ----------
    // Her sene: geçmişde bolmaly däl; "after" berlen bolsa – şol seneden öň bolmaly däl (şol gün bolup biler).
    // Ýalňyşlyk diňe meýdança terk edilende ýa-da ugradylanda görkezilýär, ýazyp durka däl.
    var dateFields = [];
    var dateErrorEls = [];

    function dateField(id, label, errorId, after) {
        var field = U.setupDateField($(id), validateDates);
        field.label = label;
        field.after = after || null;
        field.errorEl = $(errorId);
        field.error = '';
        dateFields.push(field);
        if (dateErrorEls.indexOf(field.errorEl) < 0) dateErrorEls.push(field.errorEl);
        return field;
    }

    var entryDate = dateField('trEntryDate', 'Entry date', 'trEscortDateError');
    dateField('trExitDate', 'Exit date', 'trEscortDateError', entryDate);
    dateField('trCarDate', 'Date', 'trCarDateError');
    var groupStart = dateField('trGroupStart', 'Start date', 'trGroupDateError');
    dateField('trGroupEnd', 'End date', 'trGroupDateError', groupStart);
    var departure = dateField('trFtDate', 'Departure date', 'trFtDateError');
    dateField('trFtReturn', 'Return date', 'trFtDateError', departure);

    function validateDates() {
        var today = U.startOfToday();
        dateFields.forEach(function (f) {
            var d = U.parseUserDate(f.text.value);
            var start = f.after ? U.parseUserDate(f.after.text.value) : null;

            // Senenamany ýazylan sene bilen deňle we geçen günleri ýap
            f.native.value = d ? U.toISO(d) : '';
            f.native.min = U.toISO(start && start > today ? start : today);

            var err = '';
            if (f.text.value.trim() && !d) err = f.label + ': enter the date as DD.MM.YYYY.';
            else if (d && d < today) err = f.label + ' cannot be in the past.';
            else if (d && start && d < start) err = f.label + ' cannot be before the ' + f.after.label.toLowerCase() + '.';

            f.error = err;
            f.text.setCustomValidity(err);
            U.setInvalid(f.text, err && f.committed);
        });

        // Her topar üçin (meselem Entry/Exit) görkezilmeli ilkinji ýalňyşlyk; gizlin/öçürilen meýdançalar hasaba alynmaýar
        dateErrorEls.forEach(function (el) {
            var first = null;
            dateFields.forEach(function (f) {
                if (!first && f.errorEl === el && f.error && f.committed && !f.text.matches(':disabled')) first = f;
            });
            el.textContent = first ? first.error : '';
            el.hidden = !first;
        });
    }

    // ---------- WhatsApp habary ----------
    function darvazaLine(lines, id) {
        if ($(id).checked) lines.push('Plans to visit Darvaza: Yes');
    }

    var MESSAGES = {
        escort: function () {
            var list = [];
            if (cars()) list.push(plural(cars(), 'car', 'cars'));
            if (motorhomes()) list.push(plural(motorhomes(), 'motorhome', 'motorhomes'));
            if (motorcycles()) list.push(plural(motorcycles(), 'motorcycle', 'motorcycles'));
            var lines = ['Your vehicles: ' + list.join(', ')];
            if (motorcycles()) lines.push('Motorcycle luggage in escort vehicle: ' + ($('trLuggage').checked ? 'Yes' : 'No'));
            lines.push(
                'Travellers: ' + escortTravellers(),
                'Entry: ' + val('trEntry') + ', ' + val('trEntryDate'),
                'Exit: ' + val('trExit') + ', ' + val('trExitDate'),
                'Route: ' + val('trEscortRoute')
            );
            darvazaLine(lines, 'trEscortDarvaza');
            return lines;
        },
        car: function () {
            var lines = [
                'Travellers: ' + carTravellers(),
                'Vehicle: ' + carVehicleText(),
                'Trip type: ' + checkedLabel('carTrip')
            ];
            if (checked('carTrip').value === 'citytour') {
                lines.push('City: ' + val('trCity'), 'Duration: ' + val('trTourDuration'));
            } else {
                lines.push('From: ' + val('trCarFrom'), 'To: ' + val('trCarTo'));
            }
            lines.push(
                'Date: ' + val('trCarDate') + ', ' + val('trCarTime'),
                'Suitcases: ' + suitcases()
            );
            darvazaLine(lines, 'trCarDarvaza');
            return lines;
        },
        group: function () {
            var lines = [
                'Group size: ' + val('trGroupSize'),
                'Dates: ' + val('trGroupStart') + ' – ' + val('trGroupEnd'),
                'Route: ' + val('trGroupRoute'),
                'Guide language: ' + val('trGuideLanguage')
            ];
            darvazaLine(lines, 'trGroupDarvaza');
            return lines;
        },
        flight: function () {
            var mode = checked('ftMode').value;
            var from = val('trFtFrom');
            var to = val('trFtTo');
            var ret = checked('ftTrip').value === 'return';
            var lines = [
                'Transport: ' + checkedLabel('ftMode'),
                'Route: ' + from + ' → ' + to + (isDirect(mode, from, to) ? ' (direct)' : ' (via Ashgabat)'),
                'Trip: ' + checkedLabel('ftTrip'),
                'Date: ' + val('trFtDate')
            ];
            if (ret) lines.push('Return date: ' + val('trFtReturn'));
            lines.push('Passengers: ' + passengers());
            return lines;
        }
    };

    form.addEventListener('submit', function (e) {
        e.preventDefault();

        if (current === 'escort' && vehicleCount() === 0) {
            vehiclesError(true);
            $('trCars').parentNode.querySelector('[data-step="1"]').focus();
            return;
        }

        dateFields.forEach(function (f) { f.committed = true; });
        validateDates();
        checkGroupSize();
        if (!form.reportValidity()) return;

        // Seneler bir görnüşde: GG.AA.ÝÝÝÝ
        dateFields.forEach(function (f) {
            var d = U.parseUserDate(f.text.value);
            if (d) f.text.value = U.formatDate(d);
        });

        var lines = ['*Transport Request: ' + panels[current].dataset.title + '*', '']
            .concat(MESSAGES[current]())
            .concat([
                '',
                'Name: ' + val('trName'),
                'Country: ' + val('trCountry'),
                'Phone: ' + val('trPhone'),
                'Email: ' + val('trEmail')
            ]);
        var comment = val('trComment');
        if (comment) lines.push('Comment: ' + comment);

        U.openWhatsApp(lines);
    });

    // ---------- Aç / ýap ----------
    var modal = overlay.querySelector('.hb-modal');

    function openModal(service) {
        lastFocus = document.activeElement;
        if (service) selectService(service);
        validateDates();
        overlay.hidden = false;
        modal.scrollTop = 0;
        // Animasiýa işlär ýaly: reflow et, soň klasy goş
        void overlay.offsetWidth;
        overlay.classList.add('is-open');
        document.body.classList.add('hb-lock');
        overlay.querySelector('.hb-close').focus();
    }

    function closeModal() {
        overlay.classList.remove('is-open');
        document.body.classList.remove('hb-lock');
        setTimeout(function () { overlay.hidden = true; }, 200);
        if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    // <button data-open-transport> ýa-da data-open-transport="car" – belli bir goýmany açmak üçin
    document.querySelectorAll('[data-open-transport]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            openModal(btn.dataset.openTransport);
        });
    });

    overlay.addEventListener('click', function (e) {
        if (e.target === overlay || e.target.closest('[data-tr-close]')) {
            closeModal();
            return;
        }
        var go = e.target.closest('[data-tr-goto]');
        if (go) {
            selectService(go.dataset.trGoto);
            modal.scrollTop = 0;
            var radio = form.querySelector('input[name="service"][value="' + go.dataset.trGoto + '"]');
            if (radio) radio.focus();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !overlay.hidden) closeModal();
    });

    // Başlangyç ýagdaý
    onVehiclesChange();
    updateCarVehicles();
    updateCarTrip();
    updateFlight();
    selectService(checked('service').value);
})();
