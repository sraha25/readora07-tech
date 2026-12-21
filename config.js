/**
 * Readora Configuration File
 * Centralized configuration for sensitive data and application settings
 * This file should be loaded before all other scripts
 */

(function() {
    'use strict';

    const ReadoraConfig = {
        // Contact Information
        contact: {
            whatsapp: {
                number: '919330233178',
                display: '+91 9330233178'
            },
            phone: {
                primary: '919330233178',
                display: '+91 9330233178'
            },
            email: 'readora07@gmail.com',
            originPincode: '700127'
        },

        // Social Media Links
        social: {
            instagram: {
                url: 'https://www.instagram.com/readorabookshop?igsh=MWxvZDk4cmswMGk1MA==',
                handle: '@readorabookshop',
                shareUrl: 'https://www.instagram.com/readorabookshop?igsh=MWxvZDk4cmswMGk1MA==',
                dmUrl: 'https://ig.me/m/readorabookshop'
            },
            facebook: {
                url: 'https://www.facebook.com/share/17JzLNsUGm/',
                shareUrl: 'https://www.facebook.com/share/18EYaTLuCk/',
                messengerUrl: 'https://m.me/718957201308613'
            },
            whatsapp: {
                baseUrl: 'https://wa.me',
                url: 'https://wa.me/919330233178'
            }
        },

        // Application Settings
        app: {
            name: 'Readora',
            version: '1.0.0',
            currency: '₹',
            currencyCode: 'INR',
            deliveryFee: 49,
            freeDeliveryThreshold: 599,
            maxQuantityPerItem: 10,
            defaultImage: 'bookimg.jpeg'
        },

        // Google Apps Script Configuration
        googleAppsScript: {
            sheetUrl: 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec',
            reviewEndpoint: 'https://script.google.com/macros/s/AKfycbytkKNosSa4ntwBl7RqFn0JtxK4Gy8EkoiWTgaSgjl_OcMoB-25C4qmTsWCbx46oRn-XQ/exec'
        },

        // Storage Keys
        storage: {
            cart: 'readoraCart',
            books: 'readoraBooks',
            booksVersion: 'readoraBooksVersion',
            appVersion: 'readoraAppVersion'
        },

        // Coupons are validated server-side via Supabase `coupons` table (validate_coupon_and_quote RPC)
        coupons: {},

        // Security Settings
        security: {
            enableCSRF: true,
            sanitizeInput: true,
            maxInputLength: 1000
        }
    };

    // Expose to global scope
    window.ReadoraConfig = ReadoraConfig;

    // Helper functions
    window.ReadoraConfig.getWhatsAppUrl = function(message) {
        const encodedMessage = encodeURIComponent(message || '');
        return `${this.social.whatsapp.url}?text=${encodedMessage}`;
    };

    window.ReadoraConfig.getInstagramUrl = function() {
        return this.social.instagram.shareUrl;
    };

    window.ReadoraConfig.getFacebookUrl = function() {
        return this.social.facebook.shareUrl;
    };

    window.ReadoraConfig.getFacebookMessageUrl = function() {
        return this.social.facebook.messengerUrl;
    };

    window.ReadoraConfig.getInstagramMessageUrl = function() {
        return this.social.instagram.dmUrl || this.social.instagram.url;
    };

    // Request the complete public catalog from the current Apps Script deployment.
    window.ReadoraConfig.getBooksUrl = function(type) {
        const url = new URL(this.googleAppsScript.sheetUrl);
        url.searchParams.set('action', 'getStoreBooks');
        url.searchParams.set('type', type || 'all');
        return url.toString();
    };

    window.ReadoraConfig.formatPrice = function(price) {
        return `${this.app.currency}${parseFloat(price).toFixed(2)}`;
    };


    // Real-time Delivery Fee Calculator compared against origin PIN 700127
    // Uses India Post live PIN lookup (api.postalpincode.in) + standard Indian e-commerce courier slabs (500g book)
    window.ReadoraConfig.computeCourierSlab = function(pin, state, district, subtotal) {
        const cleanPin = String(pin || '').replace(/\D/g, '').trim();
        const sub = Number(subtotal) || 0;
        const st = String(state || '').trim().toLowerCase();
        const dist = String(district || '').trim().toLowerCase();
        const n = parseInt(cleanPin, 10) || 0;

        let zone, eta, baseFee;
        if (cleanPin === '700127') {
            zone = 'Local Hub (700127)';
            eta = 'Same day / Next day';
            baseFee = 0;
        } else if (dist.includes('north 24 parganas') || dist.includes('kolkata') || (n >= 700001 && n <= 700162) || (n >= 743101 && n <= 743513)) {
            zone = 'Kolkata & North 24 Parganas';
            eta = '1–2 business days';
            baseFee = 39;
        } else if (st === 'west bengal' || (n >= 700000 && n <= 743999)) {
            zone = 'West Bengal';
            eta = '2–4 business days';
            baseFee = 49;
        } else if (['bihar', 'jharkhand', 'odisha', 'assam', 'tripura', 'sikkim', 'delhi', 'maharashtra', 'karnataka', 'tamil nadu', 'telangana'].includes(st)) {
            zone = state ? (state + ' (National Metro / East)') : 'National Metro / East';
            eta = '3–5 business days';
            baseFee = 69;
        } else {
            zone = state ? (state + ' (Rest of India)') : 'Rest of India';
            eta = '4–7 business days';
            baseFee = 79;
        }

        const freeThreshold = (window.ReadoraConfig && ReadoraConfig.app && ReadoraConfig.app.freeDeliveryThreshold) || 599;
        const fee = (sub === 0 || sub >= freeThreshold || baseFee === 0) ? 0 : baseFee;
        return {
            valid: true,
            originPincode: '700127',
            pincode: cleanPin,
            state: state || '',
            district: district || '',
            isLocal: cleanPin === '700127',
            zone,
            eta,
            baseFee,
            deliveryFee: fee
        };
    };

    window.ReadoraConfig.checkDeliveryPincodeLive = async function(rawPin, subtotal) {
        const pin = String(rawPin || '').replace(/\D/g, '').trim();
        if (!/^[1-9][0-9]{5}$/.test(pin)) {
            return { valid: false, message: 'Please enter a valid 6-digit Indian PIN code.' };
        }
        let state = '', district = '', postOffice = '';
        try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 3500);
            const res = await fetch('https://api.postalpincode.in/pincode/' + pin, { signal: ctrl.signal });
            clearTimeout(timer);
            const data = await res.json();
            if (Array.isArray(data) && data[0]) {
                if (data[0].Status === 'Error' || !Array.isArray(data[0].PostOffice) || !data[0].PostOffice.length) {
                    return { valid: false, message: 'Invalid PIN code — not found in India Post directory.' };
                }
                const po = data[0].PostOffice[0];
                postOffice = po.Name || '';
                district = po.District || '';
                state = po.State || '';
            }
        } catch (err) {
            // Offline/CORS fallback: calculate by PIN range vs 700127
        }
        const slab = window.ReadoraConfig.computeCourierSlab(pin, state, district, subtotal);
        slab.postOffice = postOffice;
        const placeLabel = [postOffice, district, state].filter(Boolean).join(', ') || slab.zone;
        slab.placeLabel = placeLabel;
        slab.message = slab.isLocal
            ? `✓ Local PIN 700127 (${placeLabel}) — FREE Delivery · ${slab.eta}`
            : `✓ ${placeLabel} — Delivery ₹${slab.deliveryFee}${slab.deliveryFee === 0 ? ' (Free on ₹599+!)' : ' (Free on ₹599+)'} · ${slab.eta}`;
        return slab;
    };

})();

window.ReadoraBookRef = (function () {
    const XOR_KEY = 369609; // 0x5A3C9
    const MULT = 37;
    const ADD = 19;
    function encode(rawId) {
        const s = String(rawId == null ? '' : rawId).trim();
        if (!s) return '';
        if (/^\d+$/.test(s)) {
            const n = parseInt(s, 10);
            if (Number.isSafeInteger(n) && n >= 0 && n < 200000000) {
                const scrambled = ((n ^ XOR_KEY) * MULT) + ADD;
                return 'r' + scrambled.toString(36);
            }
        }
        try {
            const b64 = btoa(unescape(encodeURIComponent('rd:' + s)))
                .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
            return 'x' + b64;
        } catch (e) {
            return s;
        }
    }
    function decode(token) {
        const t = String(token == null ? '' : token).trim();
        if (!t) return '';
        if (/^r[0-9a-z]+$/i.test(t)) {
            const val = parseInt(t.slice(1), 36);
            if (Number.isFinite(val) && (val - ADD) % MULT === 0) {
                const orig = ((val - ADD) / MULT) ^ XOR_KEY;
                if (orig >= 0) return String(orig);
            }
        }
        if (t.charAt(0) === 'x' && t.length > 1) {
            try {
                let b64 = t.slice(1).replace(/-/g, '+').replace(/_/g, '/');
                while (b64.length % 4) b64 += '=';
                const dec = decodeURIComponent(escape(atob(b64)));
                if (dec.indexOf('rd:') === 0) return dec.slice(3);
            } catch (e) {}
        }
        return t;
    }
    return { encode, decode };
})();
