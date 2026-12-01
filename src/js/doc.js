/* ========================================================================
 * MZUI: doc.js
 * https://github.com/easysoft/mzui
 * ========================================================================
 * Copyright (c) 2016 cnezsoft.com; Licensed MIT
 * ======================================================================== */

$(function() {
    var $fabNav = $('#fabNav'),
        $tocBtn = $('#tocBtn'),
        $partial = $('#partial'),
        $tocList = $('#tocList'),
        $navs = $('#navs'),
        $modalHeading = $('#tocHeading'),
        $headNav = $('#headNav'),
        scrollTopOffset = $headNav.height() * 2 + 10;

    $headNav.display({
        selector: 'a:not(.brand-name)',
        activeClass: 'active',
        target: '#navs',
        trigger: 'click',
        keyboard: false,
        name: 'headNav',
        animate: false,
        show: function() {
            $partial.empty();
            $('body').removeClass('has-index-content');
        },
        displayed: function(options) {
            $('#navs > a[data-display-auto]').trigger('click');
        }
    });

    $navs.display({
        selector: 'a',
        activeClass: 'active',
        target: '#partial',
        trigger: 'click',
        keyboard: false,
        targetZIndex: 'none',
        name: 'navs',
        show: function() {
            $fabNav.addClass('disabled');
            $tocBtn.prop('disabled', true);
        },
        shown: function() {
            $fabNav.removeClass('disabled');
            $tocBtn.prop('disabled', false);
        },
        displayed: function(options) {
            var $parent = $headNav.children('.active');
            var parentName = $parent.data('pageName');
            var parentTitle = $parent.text();
            var $element = $(options.element);
            var elementName = $element.attr('href').replace('doc/part/', '').replace('examples/', '');
            var gaOptions = {
                hitType: 'pageview',
                page: window.location.pathname + '#' + parentName + '/' + elementName,
                title: parentTitle + ' > ' + $element.text()
            };
            ga('send', gaOptions);

            $fabNav.toggleClass('hidden', !$partial.children('.section').children('.heading').children('.title').length);
        }
    });

    $('body').on('click', 'a[data-example-page]', function(event) {
        var href = this.href;
        var $page = $navs.children('a').filter(function() { return this.href === href; });
        if (!$page.length || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        var navigate = function() { $page.trigger('click').focus(); };
        var $panel = $(this).closest('.display-layer .display');
        if ($panel.length) {
            var display = $.Display.all[$panel.attr('data-display-name')];
            display.$.one('hidden', navigate);
            display.hide();
        } else navigate();
    });

    $tocBtn.display({
        trigger: 'click',
        triggerMethod: 'toggle',
        target: '#tocModal',
        backdrop: true,
        name: 'tocModal',
        show: function() {
            $fabNav.addClass('open').find('.btn').removeClass('primary');
            $tocList.empty();
            $partial.children('.section').each(function(idx) {
                var title = $(this).children('.heading').children('.title').first().text().trim();
                if (!title) return;
                if (!this.id) {
                    var id = 'section-' + idx;
                    while (document.getElementById(id)) id += '-';
                    this.id = id;
                }
                $('<a class="item">').attr('href', '#' + this.id).text(title).appendTo($tocList);
            });
            $modalHeading.text($('#navs > .active').text() + '目录');
        },
        hide: function() {
            $fabNav.removeClass('open').find('.btn').addClass('primary');
        }
    });

    $tocList.on('click', 'a', function(e) {
        e.preventDefault();
        var section = document.getElementById(this.getAttribute('href').slice(1));
        $tocBtn.one('hidden', function() {
            var $section = $(section);
            if (!$section.is('[tabindex]')) $section.attr('tabindex', '-1');
            section.focus();
            $(window).scrollTop($section.offset().top - scrollTopOffset);
        });
        $.Display.dismiss('tocModal');
    });

    $(document).on('display.displayed', function(e, display, $trigger, options) {
        if(window.prettyPrint && options.$target && options.$target.find('.prettyprint').length) {
            window.prettyPrint();
        }
    });

    $('body').on($.TapName, '.btn-begin', function() {
        $('#beginLink').trigger('click');
    });

    if(!window.localStorage.getItem('mzuiTip') && $(window).width() > 1200) {
        $.messager.warning("MZUI 专为移动端设计，在移动设备上访问效果更佳。", {placement: 'top-center', targetZIndex: 3000});
        window.localStorage.setItem('mzuiTip', new Date().toLocaleString());
    }
});
