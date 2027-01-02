// Demo cart: counts items on screen only. No payment, nothing is sent anywhere.
let count = 0, timer;
function addToOrder(name) {
  count++;
  document.querySelector('#cart').textContent = `Order (${count})`;
  const t = document.querySelector('.toast');
  t.textContent = `${name} added to your order`;
  t.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('on'), 2200);
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
