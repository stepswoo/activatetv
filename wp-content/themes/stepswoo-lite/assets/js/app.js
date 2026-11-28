/* StepsWoo Lite - mobile menu. No dependencies. */
(function () {
	'use strict';

	var burger = document.querySelector('.sw-burger');
	var nav = document.getElementById('sw-nav');
	if (!burger || !nav) { return; }

	function setOpen(open) {
		nav.classList.toggle('is-open', open);
		burger.setAttribute('aria-expanded', open ? 'true' : 'false');
	}

	burger.addEventListener('click', function () {
		setOpen(burger.getAttribute('aria-expanded') !== 'true');
	});

	document.addEventListener('keydown', function (e) {
		if (e.key === 'Escape' && nav.classList.contains('is-open')) {
			setOpen(false);
			burger.focus();
		}
	});

	document.addEventListener('click', function (e) {
		if (nav.classList.contains('is-open') &&
			!nav.contains(e.target) && !burger.contains(e.target)) {
			setOpen(false);
		}
	});
})();
