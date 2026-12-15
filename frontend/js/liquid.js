// The white panel on the auth card is one SVG path. When the card flips between login and
// register the panel is pulled back into its edge, then pushed out on the other side.
(function () {
  var W = 1000;
  var H = 640;
  var ROWS = 22;
  var DURATION = 1100;

  var ys = [];
  var lag = [];
  for (var i = 0; i <= ROWS; i++) {
    ys.push((i / ROWS) * H);
    // each row trails its neighbour a little, which is what makes the edge look liquid
    lag.push(0.5 + 0.5 * Math.sin(i * 0.62 + 1.1));
  }

  // how far the panel reaches into the card at a given height (gives the S-shaped edge)
  function reach(y) {
    return 560 + 64 * Math.sin(y / 96 + 0.7) + 26 * Math.sin(y / 41 + 2.1);
  }
  function clamp01(n) { return Math.min(1, Math.max(0, n)); }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  // Catmull-Rom points to cubic bezier segments
  function smooth(points) {
    var d = '';
    for (var i = 0; i < points.length - 1; i++) {
      var p0 = points[i - 1] || points[i];
      var p1 = points[i];
      var p2 = points[i + 1];
      var p3 = points[i + 2] || p2;
      var c1x = p1[0] + (p2[0] - p0[0]) / 6;
      var c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6;
      var c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += 'C' + [c1x, c1y, c2x, c2y, p2[0], p2[1]].map(function (n) { return n.toFixed(1); }).join(' ');
    }
    return d;
  }

  // p = 0: resting on the `from` side, p = 1: resting on the `to` side
  function pathFor(from, to, p) {
    var retreating = p < 0.5;
    var q = retreating ? p * 2 : (p - 0.5) * 2;
    var onLeft = (retreating ? from : to) === 'login';
    var left = [];
    var right = [];

    ys.forEach(function (y, i) {
      var r = ease(clamp01((q - 0.5 * lag[i]) / 0.5));
      var width = reach(y) * (retreating ? 1 - r : r);
      left.push([onLeft ? 0 : W - width, y]);
      right.push([onLeft ? width : W, y]);
    });
    right.reverse();

    return 'M' + left[0][0].toFixed(1) + ' ' + left[0][1] + smooth(left) +
      'L' + right[0][0].toFixed(1) + ' ' + right[0][1].toFixed(1) + smooth(right) + 'Z';
  }

  function createWave(pathEl, startMode, hooks) {
    var current = startMode;
    var frame = 0;
    pathEl.setAttribute('d', pathFor(current, current, 0));

    return function goTo(mode) {
      if (mode === current) return;
      var from = current;
      current = mode;
      cancelAnimationFrame(frame);

      var draw = function (p) { pathEl.setAttribute('d', pathFor(from, mode, p)); };

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        draw(1);
        hooks.onMidpoint();
        hooks.onSettled();
        return;
      }

      var start = null;
      var passedMiddle = false;
      function tick(now) {
        if (start === null) start = now;
        var p = clamp01((now - start) / DURATION);
        draw(p);
        if (!passedMiddle && p >= 0.5) { passedMiddle = true; hooks.onMidpoint(); }
        if (p < 1) frame = requestAnimationFrame(tick);
        else hooks.onSettled();
      }
      frame = requestAnimationFrame(tick);
    };
  }

  window.createWave = createWave;
})();
