(function ($) {
    'use strict';

    const SLOT_WIDTH = 180;
    let currentOffset = 0;
    let guideData = null;
    let activeCategory = 'all';

    function factCheckPanel() {
        let $panel = $('#stepswoo-fact-check-panel');
        if (!$panel.length) {
            $('body').append(
                '<aside id="stepswoo-fact-check-panel" class="stepswoo-fact-check-panel" aria-label="Article Fact Check">' +
                    '<div class="stepswoo-fact-check-head"><strong>Verify Official Sources</strong><button type="button" class="stepswoo-fact-check-close" aria-label="Close">&times;</button></div>' +
                    '<div class="stepswoo-fact-check-body"><p class="stepswoo-fact-check-loading">Loading official sources…</p></div>' +
                '</aside><div id="stepswoo-fact-check-backdrop" class="stepswoo-fact-check-backdrop"></div>'
            );
            $panel = $('#stepswoo-fact-check-panel');
            $(document).on('click', '.stepswoo-fact-check-close, #stepswoo-fact-check-backdrop', function () {
                $panel.removeClass('is-open');
                $('#stepswoo-fact-check-backdrop').removeClass('is-open');
            });
        }
        return $panel;
    }

    function openFactCheck() {
        const $panel = factCheckPanel();
        const $body = $panel.find('.stepswoo-fact-check-body');
        $panel.addClass('is-open');
        $('#stepswoo-fact-check-backdrop').addClass('is-open');
        $body.html('<p class="stepswoo-fact-check-loading">Loading official sources…</p>');

        $.post(stepswooTVSchedule.ajax_url, {
            action: 'stepswoo_tv_schedule_fact_check',
            nonce: stepswooTVSchedule.nonce,
            post_id: stepswooTVSchedule.post_id
        }).done(function (response) {
            if (!response || !response.success) {
                $body.html('<p class="stepswoo-fact-check-error">' + escapeHtml((response && response.data && response.data.message) || 'Fact Check could not be completed.') + '</p>');
                return;
            }
            const official = response.data.official || '';
            const activation = response.data.activation || '';
            if (!official && !activation) {
                $body.html('<p class="stepswoo-fact-check-result">Official source links are not available for this article yet.</p>');
                return;
            }
            let html = '<div class="stepswoo-fact-check-result stepswoo-source-links">';
            if (official) html += '<a href="' + escapeHtml(official) + '" target="_blank" rel="nofollow noopener sponsored">Official Website</a>';
            if (activation) html += '<a href="' + escapeHtml(activation) + '" target="_blank" rel="nofollow noopener sponsored">Activation Website</a>';
            $body.html(html + '</div><p class="stepswoo-fact-check-note">Stay safe — use only the official Channel Website and Activation Website.</p>');
        }).fail(function (xhr) {
            const message = (xhr.responseJSON && xhr.responseJSON.data && xhr.responseJSON.data.message)
                ? xhr.responseJSON.data.message
                : 'Fact Check could not be completed. Please try again.';
            $body.html('<p class="stepswoo-fact-check-error">' + escapeHtml(message) + '</p>');
        });
    }

    $(document).on('click', '.stepswoo-schedule-social-action', function () {
        const $button = $(this);
        const action = $button.data('stepswoo-action');

        if (action === 'fact-check') {
            $('#stepswoo-fact-check-panel .stepswoo-fact-check-head strong').text('Verify Official Sources');
            openFactCheck();
            return;
        }

        if (action === 'share') {
            const shareData = { title: document.title, url: window.location.href };
            if (navigator.share) {
                navigator.share(shareData).catch(function () {});
            } else if (navigator.clipboard) {
                navigator.clipboard.writeText(window.location.href).then(function () {
                    $button.addClass('is-active');
                    setTimeout(function () { $button.removeClass('is-active'); }, 1200);
                });
            }
            return;
        }

        $button.toggleClass('is-active');
    });

    function parseDate(str) { return new Date(str); }
    function formatTime(date) {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    }
    function getDuration(start, end) {
        const mins = Math.round((end - start) / 60000);
        if (mins < 60) return mins + " min";
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return m > 0 ? h + " hr " + m + " min" : h + " hr";
    }
    function minutesDiff(start, end) { return (end - start) / 60000; }
    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    function normalizeChannel(value) {
        return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }
    function findChannelFromPost(channels) {
        const rawText = String(stepswooTVSchedule.post_title || '') + ' ' + String(stepswooTVSchedule.post_slug || '');
        const source = normalizeChannel(rawText);
        const words = rawText.toLowerCase().split(/[^a-z0-9]+/).map(normalizeChannel).filter(function (word) {
            return word.length >= 3;
        });
        const matches = [];

        channels.forEach(function (ch) {
            const channelId = normalizeChannel(ch.id);
            const channelName = normalizeChannel(ch.name);
            let score = 0;

            // Three-letter callsigns (such as MTV or CNN) must be a real
            // standalone word. Otherwise a URL like "...com-tv" can falsely
            // create an "mtv" match across the hyphen.
            if (channelId.length >= 4 && source.indexOf(channelId) !== -1) {
                score = 200 + channelId.length;
            } else if (channelName.length >= 4 && source.indexOf(channelName) !== -1) {
                score = 180 + channelName.length;
            } else {
                words.forEach(function (word) {
                    if (channelId === word || channelName === word) {
                        score = Math.max(score, 160 + word.length);
                    }
                });
            }

            if (score > 0) {
                matches.push({ channel: ch, score: score });
            }
        });

        matches.sort(function (a, b) { return b.score - a.score; });
        return matches.length ? normalizeChannel(matches[0].channel.id) : '';
    }

    function loadData(offset = 0) {
        currentOffset = offset;
        const $grid = $('#tv-epg-grid');
        const $loading = $('.tv-epg-loading');

        $grid.hide();
        $loading.show().text('Loading StepsWoo');

        $.ajax({
            url: stepswooTVSchedule.ajax_url,
            type: 'POST',
            data: {
                action: 'stepswoo_tv_schedule_get_data',
                nonce: stepswooTVSchedule.nonce,
                offset: offset
            },
            success: function (response) {
                if (response.success) {
                    guideData = response.data;
                    renderGuide(guideData, activeCategory);
                } else {
                    $loading.text(response.data?.message || 'Failed to load guide data.');
                }
            },
            error: function () {
                $loading.text('Network error while loading guide.');
            }
        });
    }

    function renderGuide(data, categoryFilter = 'all') {
        const $grid = $('#tv-epg-grid');
        const $loading = $('.tv-epg-loading');

        let channels = data.channels || [];
        if (!Array.isArray(channels) || channels.length === 0) {
            $loading.text('No channels found.');
            return;
        }

        // A channel shortcode receives the complete cached API response, then
        // displays only the requested callsign (for example, ESPN or CNN).
        let requestedChannel = normalizeChannel(stepswooTVSchedule.channel);
        const isAutoChannel = requestedChannel === 'auto';

        if (isAutoChannel) {
            requestedChannel = findChannelFromPost(channels);
        }

        if (isAutoChannel && !requestedChannel) {
            $('#stepswoo-tv-schedule').hide();
            return;
        }

        if (requestedChannel) {
            channels = channels.filter(function (ch) {
                return normalizeChannel(ch.id) === requestedChannel;
            });
            if (channels.length === 0) {
                if (isAutoChannel) {
                    $('#stepswoo-tv-schedule').hide();
                } else {
                    $loading.text('This channel is not available in the current lineup.');
                }
                return;
            }
        }

        if (requestedChannel && channels.length === 1) {
            $('#stepswoo-tv-schedule .stepswoo-tv-schedule-title-name').text(channels[0].name || channels[0].id || '');
        } else {
            $('#stepswoo-tv-schedule .stepswoo-tv-schedule-title-name').text('All Channels');
        }

        const now = new Date();
        now.setMinutes(0, 0, 0);
        now.setHours(now.getHours() + currentOffset);

        const hoursToShow = parseInt(stepswooTVSchedule.hours) || 6;
        const startTime = new Date(now);
        const endTime = new Date(now.getTime() + hoursToShow * 60 * 60 * 1000);

        const slots = [];
        let slotTime = new Date(startTime);
        while (slotTime < endTime) {
            slots.push(new Date(slotTime));
            slotTime = new Date(slotTime.getTime() + 30 * 60 * 1000);
        }

        let html = '';

        // Channels column
        html += '<div class="tv-epg-channels">';
        html += '<div class="tv-epg-channel" style="height:40px;border-bottom:none;"></div>';

        const visibleChannels = [];

        channels.forEach(function (ch) {
            let programs = ch.programs || [];

            // Category filter
            if (categoryFilter !== 'all') {
                programs = programs.filter(function (p) {
                    return (p.category || '').toLowerCase() === categoryFilter.toLowerCase();
                });
            }

            // Only show channel if it has at least one program in the time range after filter
            const hasVisible = programs.some(function (p) {
                const s = parseDate(p.start);
                const e = parseDate(p.end);
                return e > startTime && s < endTime;
            });

            if (!hasVisible) return;

            visibleChannels.push({ ch: ch, programs: programs });

            const logo = ch.logo || '';
            const name = ch.name || 'Unknown';
            const initials = (ch.id || name).substring(0, 2).toUpperCase();
            html += `
                <div class="tv-epg-channel">
                    <div class="tv-epg-logo-wrap">
                        <img class="tv-epg-channel-logo" src="${logo}" alt="" 
                             onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                        <span class="tv-epg-logo-fallback" style="display:none;">${escapeHtml(initials)}</span>
                    </div>
                    <span class="tv-epg-channel-name">${escapeHtml(name)}</span>
                </div>`;
        });

        html += '</div>';

        // Programs area
        html += '<div class="tv-epg-programs">';
        html += '<div class="tv-epg-timeline">';
        slots.forEach(function (t) {
            html += `<div class="tv-epg-time-slot">${formatTime(t)}</div>`;
        });
        html += '</div>';

        const totalWidth = slots.length * SLOT_WIDTH;

        visibleChannels.forEach(function (item) {
            const programs = item.programs;
            html += `<div class="tv-epg-row" style="width:${totalWidth}px;">`;

            programs.forEach(function (prog) {
                const start = parseDate(prog.start);
                const end = parseDate(prog.end);
                if (isNaN(start) || isNaN(end)) return;
                if (end <= startTime || start >= endTime) return;

                const leftMin = Math.max(0, minutesDiff(startTime, start));
                const rightMin = Math.min(hoursToShow * 60, minutesDiff(startTime, end));
                const widthMin = rightMin - leftMin;
                if (widthMin <= 0) return;

                const leftPx = (leftMin / 30) * SLOT_WIDTH;
                const widthPx = (widthMin / 30) * SLOT_WIDTH;

                const catClass = 'cat-' + (prog.category || 'other').toLowerCase().replace(/\s+/g, '-');
                const badges = [];
                if (prog.new) badges.push('<span class="tv-epg-badge new">NEW</span>');
                if (prog.live) badges.push('<span class="tv-epg-badge live">LIVE</span>');

                html += `
                    <div class="tv-epg-program ${catClass}" 
                         style="left:${leftPx}px; width:${Math.max(widthPx - 4, 40)}px;"
                         data-title="${escapeHtml(prog.title)}"
                         data-start="${start.toISOString()}"
                         data-end="${end.toISOString()}"
                         data-desc="${escapeHtml(prog.description || '')}"
                         data-cat="${escapeHtml(prog.category || '')}">
                        <div class="tv-epg-program-title">${escapeHtml(prog.title)} ${badges.join('')}</div>
                        <div class="tv-epg-program-time">${formatTime(start)} – ${formatTime(end)}</div>
                    </div>`;
            });

            html += '</div>';
        });

        // Now line
        const nowMs = Date.now();
        if (nowMs >= startTime.getTime() && nowMs <= endTime.getTime()) {
            const nowLeft = (minutesDiff(startTime, new Date(nowMs)) / 30) * SLOT_WIDTH;
            html += `<div class="tv-epg-now-line" style="left:${nowLeft}px;"></div>`;
        }

        html += '</div>';

        $grid.html(html).show();
        $loading.hide();

        $('#tv-epg-time-label').text(formatTime(startTime) + ' – ' + formatTime(endTime));

        $grid.find('.tv-epg-program').on('click', function () {
            const $this = $(this);
            showModal({
                title: $this.data('title'),
                start: $this.data('start'),
                end: $this.data('end'),
                desc: $this.data('desc'),
                cat: $this.data('cat')
            });
        });
    }

    function showModal(prog) {
        let $modal = $('#tv-epg-modal');
        if (!$modal.length) {
            $('body').append(`
                <div id="tv-epg-modal" class="tv-epg-modal">
                    <div class="tv-epg-modal-content">
                        <button class="tv-epg-modal-close">&times;</button>
                        <h3 class="tv-epg-modal-title"></h3>
                        <div class="tv-epg-modal-meta"></div>
                        <div class="tv-epg-modal-desc"></div>
                    </div>
                </div>
            `);
            $modal = $('#tv-epg-modal');
            $modal.on('click', function (e) {
                if (e.target === this || $(e.target).hasClass('tv-epg-modal-close')) {
                    $modal.removeClass('active');
                }
            });
        }

        const start = new Date(prog.start);
        const end = new Date(prog.end);
        $modal.find('.tv-epg-modal-title').text(prog.title);
        $modal.find('.tv-epg-modal-meta').text(
            formatTime(start) + ' – ' + formatTime(end) + '  ·  ' + getDuration(start, end) + (prog.cat ? '  ·  ' + prog.cat : '')
        );
        $modal.find('.tv-epg-modal-desc').text(prog.desc || 'No description available.');
        $modal.addClass('active');
    }

    // Category filter
    $(document).on('click', '.tv-epg-cat', function () {
        $('.tv-epg-cat').removeClass('active');
        $(this).addClass('active');
        activeCategory = $(this).data('cat');
        if (guideData) {
            renderGuide(guideData, activeCategory);
        }
    });

    // Time navigation
    $(document).on('click', '#tv-epg-prev', function () { loadData(currentOffset - 3); });
    $(document).on('click', '#tv-epg-next', function () { loadData(currentOffset + 3); });
    $(document).on('click', '#tv-epg-now', function () { loadData(0); });

    // Horizontal scroll buttons
    $(document).on('click', '#tv-epg-scroll-left', function () {
        var $wrap = $('.tv-epg-grid-wrapper');
        $wrap.animate({ scrollLeft: $wrap.scrollLeft() - 360 }, 250);
    });
    $(document).on('click', '#tv-epg-scroll-right', function () {
        var $wrap = $('.tv-epg-grid-wrapper');
        $wrap.animate({ scrollLeft: $wrap.scrollLeft() + 360 }, 250);
    });

    $(document).ready(function () {
        if ($('#stepswoo-tv-schedule').length) {
            loadData(0);
        }
    });

})(jQuery);
