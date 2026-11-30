// Bron penjireleriniň umumy kömekçileri: Hotel Booking (hotel-booking.js) we Transportation (transport-booking.js).
// Sahypa: <script src="/js/booking-utils.js" defer> – şol iki faýldan ÖŇ ýüklenmeli.
(function () {
    'use strict';

    // Haýyşlar şu WhatsApp belgisine gelýär (diňe sanlar, + belgisiz)
    var WHATSAPP_NUMBER = '99365667050';

    // ---------- Seneler ----------
    // Sene iki ýol bilen girizilýär:
    //   1) elde ýazmak: GG.AA.ÝÝÝÝ (nokatlar özi goýulýar; 05/12/2026, 05122026, 2026-12-05 hem kabul edilýär)
    //   2) senenama düwmesi: brauzeriň öz senenamasy (gizlin type="date" meýdançasy)
    var HAS_PICKER = 'showPicker' in HTMLInputElement.prototype;

    function toISO(d) {
        var m = String(d.getMonth() + 1).padStart(2, '0');
        var day = String(d.getDate()).padStart(2, '0');
        return d.getFullYear() + '-' + m + '-' + day;
    }

    function parseISO(s) {
        var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
        return p ? new Date(+p[1], +p[2] - 1, +p[3]) : null;
    }

    function formatDate(d) {
        return String(d.getDate()).padStart(2, '0') + '.' +
            String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear();
    }

    function addDays(d, n) {
        var r = new Date(d);
        r.setDate(r.getDate() + n);
        return r;
    }

    function startOfToday() {
        var t = new Date();
        return new Date(t.getFullYear(), t.getMonth(), t.getDate());
    }

    // Ulanyjynyň ýazan senesini okaýar; nädogry bolsa null gaýtarýar (meselem 31.02.2026)
    function parseUserDate(s) {
        s = (s || '').trim();
        if (!s) return null;
        var parts = s.split(/\D+/).filter(Boolean);
        var d, m, y;
        if (parts.length === 3) {
            if (parts[0].length === 4) { y = parts[0]; m = parts[1]; d = parts[2]; }
            else { d = parts[0]; m = parts[1]; y = parts[2]; }
        } else {
            var digits = s.replace(/\D/g, '');
            if (digits.length !== 8 && digits.length !== 6) return null;
            d = digits.slice(0, 2); m = digits.slice(2, 4); y = digits.slice(4);
        }
        if (y.length === 2) y = '20' + y;
        if (y.length !== 4 || d.length > 2 || m.length > 2) return null;
        var date = new Date(+y, +m - 1, +d);
        if (date.getFullYear() !== +y || date.getMonth() !== +m - 1 || date.getDate() !== +d) return null;
        return date;
    }

    // Ýazylyşyna kömek: diňe san we nokat galdyrýar, gün we aýdan soň nokady özi goýýar
    function maskDateInput(e) {
        var el = e.target;
        var old = el.value;
        var caret = el.selectionStart == null ? old.length : el.selectionStart;
        var atEnd = caret === old.length;
        var v = old.replace(/[\/\-\s,]/g, '.').replace(/[^\d.]/g, '').replace(/\.{2,}/g, '.').replace(/^\./, '');
        if (e.inputType === 'insertText' && atEnd && (/^\d{2}$/.test(v) || /^\d{1,2}\.\d{2}$/.test(v))) v += '.';
        if (v.length > 10) v = v.slice(0, 10);
        if (v === old) return;
        el.value = v;
        var pos = atEnd ? v.length : Math.max(0, Math.min(v.length, caret + v.length - old.length));
        el.setSelectionRange(pos, pos);
    }

    // <div class="hb-date"> içindäki sene meýdançasyny işledýär. Sene üýtgände onChange() çagyrylýar.
    // Gaýtarýan obýekti: { text, native, committed } – committed: ulanyjy meýdança bilen işini gutardymy
    // (ýalňyşlyk diňe meýdança terk edilende ýa-da ugradylanda görkezilýär, ýazyp durka däl).
    function setupDateField(text, onChange) {
        var wrap = text.closest('.hb-date');
        var field = {
            text: text,
            native: wrap.querySelector('.hb-date-native'),
            committed: false
        };
        if (!HAS_PICKER) wrap.classList.add('hb-date--fallback');

        wrap.querySelector('.hb-date-btn').addEventListener('click', function () {
            try {
                field.native.showPicker();
            } catch (err) {
                field.native.focus();
            }
        });

        function fromPicker() {
            var d = parseISO(field.native.value);
            text.value = d ? formatDate(d) : '';
            field.committed = true;
            onChange();
        }
        field.native.addEventListener('input', fromPicker);
        field.native.addEventListener('change', fromPicker);

        text.addEventListener('input', function (e) {
            maskDateInput(e);
            field.committed = false;
            onChange();
        });
        text.addEventListener('change', function () {
            var d = parseUserDate(text.value);
            if (d) text.value = formatDate(d);
            field.committed = true;
            onChange();
        });
        return field;
    }

    function setInvalid(el, invalid) {
        if (invalid) el.setAttribute('aria-invalid', 'true');
        else el.removeAttribute('aria-invalid');
    }

    // ---------- Sanaýjylar (− 2 +) ----------
    // <div class="hb-stepper" data-min data-max> … <output class="hb-step-value"> …
    // Baha üýtgände onChange(value) çagyrylýar. Gaýtarýan funksiýasy häzirki bahany berýär.
    function setupStepper(stepper, onChange) {
        var min = +stepper.dataset.min;
        var max = +stepper.dataset.max;
        var out = stepper.querySelector('.hb-step-value');
        var dec = stepper.querySelector('[data-step="-1"]');
        var inc = stepper.querySelector('[data-step="1"]');

        function value() {
            return +out.textContent;
        }

        function sync() {
            var v = value();
            dec.disabled = v <= min;
            inc.disabled = v >= max;
        }

        stepper.addEventListener('click', function (e) {
            var btn = e.target.closest('.hb-step');
            if (!btn) return;
            out.textContent = Math.min(max, Math.max(min, value() + +btn.dataset.step));
            sync();
            if (onChange) onChange(value());
        });
        sync();
        return value;
    }

    // ---------- WhatsApp ----------
    function openWhatsApp(lines) {
        var url = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(lines.join('\n'));
        var win = window.open(url, '_blank');
        if (win) {
            win.opener = null;
        } else {
            // Popup bloklanan bolsa, şol sahypada aç
            window.location.href = url;
        }
    }

    window.GMBooking = {
        toISO: toISO,
        formatDate: formatDate,
        addDays: addDays,
        startOfToday: startOfToday,
        parseUserDate: parseUserDate,
        setupDateField: setupDateField,
        setInvalid: setInvalid,
        setupStepper: setupStepper,
        openWhatsApp: openWhatsApp
    };
})();
