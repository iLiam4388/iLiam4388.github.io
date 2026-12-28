// All scenes share a 16:9 stage.
const W = 832, H = 468, tau = Math.PI * 2;
const cyan = '#41edf4', white = '#f5fcff';
const mix = (a, b, p) => a + (b - a) * p;
function ease(t, start, end) {
  const p = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return p * p * (3 - 2 * p);
}

export function createTour(canvas, logo) {
  const c = canvas.getContext('2d', {alpha: false});
  c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);

  function layer(x, y, scale, alpha, draw) {
    if (alpha <= 0 || scale <= 0) return;
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.globalAlpha *= alpha;
    draw();
    c.restore();
  }
  function box(x, y, w, h, r, fill) {
    c.fillStyle = fill;
    if (!r) return c.fillRect(x, y, w, h);
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function dot(x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
  function path(d, color, width = 0) {
    const shape = new Path2D(d);
    if (!width) {
      c.fillStyle = color;
      c.fill(shape);
      return;
    }
    c.lineCap = c.lineJoin = 'round';
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(shape);
  }
  function label(text, x, y, size, color = white, weight = 600) {
    c.fillStyle = color;
    c.font = weight + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
    c.fillText(text, x, y);
    return c.measureText(text).width;
  }
  function gradient(x, y, u, v, ...colors) {
    const g = c.createLinearGradient(x, y, u, v);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function glow(x, y, radius, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    box(x - radius, y - radius, 2 * radius, 2 * radius, 0, g);
  }
  function brand(x, y, size) {
    layer(x, y, size, 1, () => {
      if (logo.naturalWidth) c.drawImage(logo, -4, -50, 61, 61);
      c.letterSpacing = '-2px';
      const w = label('Liam’s', 64, 0, 52, white, 850);
      label('Media', 76 + w, 0, 52, cyan, 850);
    });
  }

  // A silent, procedural visualizer. The bars follow a shared moving envelope.
  function level(angle, t) {
    const swell = Math.sin(3*angle - 3*t) + .55*Math.cos(7*angle + 4*t);
    return 5 + (9 + 14*swell*swell) * (.66 + .34*Math.sin(29*angle + 7*t));
  }

  function rings(t, x, mode = 'logo') {
    const mic = mode === 'mic', live = mode === 'live';
    const ink = mic ? '#260d51' : live ? '#021d34' : '#05132f';
    const light = mic ? '#ff90db' : live ? '#50ffce' : '#47eaff';
    const edge = mic ? '#892be9' : live ? '#008cbf' : '#1457fa';
    const pulse = .5 + .5*Math.cos(t*4.6);
    box(0, 0, W, H, 0, ink);
    glow(x+100, 256, 484, edge+'bb');
    glow(x-55, 186, 282, light+'47');
    layer(x, 234, 1, 1, () => {
      function ring(r, color, lineWidth) {
        c.beginPath();
        c.arc(0, 0, r, 0, tau);
        c.strokeStyle = color;
        c.lineWidth = lineWidth;
        c.stroke();
      }
      // Large outgoing broadcast rings and two brighter wave crests.
      for (let i = 0; i < 14; i++) {
        const r = 96 + 26*i + ((t*33 % 26 + 26) % 26);
        layer(0, 0, 1, .26*ease(r,96,158)*(1-ease(r,220,460)), () => ring(r, light, 1.3));
      }
      for (let i = 0; i < 2; i++) {
        const p = (t*.53 + i*.5 + 3) % 1;
        layer(0,0,1,.66*(1-p)**2, () => ring(87 + 220*p, light, 3));
      }
      const spectrum = gradient(-130, -60, 124, 120, light, white, light, mic ? '#aa75ff' : '#739bff');
      if (mic || live) {
        for (let i = -48; i <= 48; i++) {
          const h = level(i*.091, t)*1.7;
          box(i*9-2, -h, 4, h*2, 2, light+'aa');
        }
      }
      c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i < 128; i++) {
        const a = i*tau/128, dx = Math.cos(a), dy = Math.sin(a);
        const inner = 104 + pulse*4, outer = inner + level(a,t);
        c.moveTo(inner*dx, inner*dy);
        c.lineTo(outer*dx, outer*dy);
      }
      c.strokeStyle = spectrum;
      c.lineWidth = 2.9;
      c.stroke();
      glow(0, 0, 138, light+'aa');
      const radius = 85 + pulse*4;
      dot(0, 0, radius, gradient(-60,-90,50,85, mic ? '#8436b2' : '#134d82',ink,'#071330'));
      ring(radius, spectrum, 2.5);
      ring(radius+6, light+'80', 1);
      if (mic) {
        box(-22,-51,44,70,22,white);
        path('M-36 -9V-3A36 36 0 0 0 36 -3V-9 M0 35V51 M-20 51H20',white,7);
      } else if (live) {
        dot(0,0,13,white);
        path('M-23 -24Q-45 0 -23 24 M23 -24Q45 0 23 24 M-38 -39Q-74 0 -38 39 M38 -39Q74 0 38 39',white,8);
      } else if (logo.naturalWidth) {
        const side = 116 + pulse*6;
        c.drawImage(logo, -side*.45, -side/2, side, side);
      }
    });
  }

  function hero(t, outro = false) {
    const flight = outro ? 0 : ease(t, .2, 1.1) - ease(t, 2.35, 3.35);
    const slide = outro ? 1 - ease(t, 17.1, 18.48) : ease(t, 3.22, 4.25);
    if (outro) t -= 19.5;
    rings(t, mix(626, W/2, slide));
    layer(-36*slide, 0, 1, 1-slide, () => {
      box(0, 0, W, H, 0, gradient(0,0,477,0,'#040e21','#05142de0','#05142d00'));
      layer(49,244,1,1, () => {
        c.letterSpacing = '-2.5px';
        const w = label('Liam’s', 0, 0, 58, white, 850);
        label('Media', 13+w, 0, 58, cyan, 850);
      });
      label('Videos   •   Live   •   News', 54, 300, 25, '#daeeff', 550);
      for (let i = 0; i < 24; i++) {
        const half = level(i*.1,t)*.44;
        box(54+i*6, 162-half, 3, half*2, 2, cyan);
      }
    });
    const icons = ['M-8 -12L12 0L-8 12Z', 'M-13 -10H13V8H-3L-10 14V8H-13Z', 'M-13 -11H13V11H-13Z M-7 -5H7 M-7 1H7 M-7 6H0'];
    icons.forEach((icon, i) => {
      const angle = (i/3 + t*.055 - .27)*tau;
      const radius = 70 + flight*110;
      layer(626 + Math.cos(angle)*radius, 234 + Math.sin(angle)*radius, flight, flight, () => {
        glow(0, 0, 50, '#2cdfea81');
        dot(0, 0, 28, gradient(-17,-22,18,25,'#96ffff','#00c6d6','#0387aa'));
        path(icon, '#002f4e', i ? 2.7 : 0);
      });
    });
  }
  function header(active) {
    box(0, 0, W, H, 0, gradient(0,0,0,H,'#131f32','#080e19'));
    box(0, 0, W, 73, 0, '#161f2d');
    brand(24, 48, .61);
    ['Home', 'Videos', 'Live', 'News'].forEach((text, i) => {
      const x = 335 + i*116;
      if (i === active) {
        box(x-15, 0, 106, 73, 0, '#1586ef15');
        box(x-15, 69, 106, 4, 1, '#31baff');
      }
      label(text, x, 46, 23, i === active ? white : '#a3b6cf', 700);
    });
  }
  function pointer(x, y, t) {
    layer(x, y, 1 - .18*Math.exp(-150*t*t), 1, () => {
      if (t >= 0 && t < .46) {
        c.save();
        c.globalAlpha *= 1-t/.46;
        c.beginPath();
        c.arc(0, 0, 7 + 62*t, 0, tau);
        c.lineWidth = 3;
        c.strokeStyle = cyan;
        c.stroke();
        c.restore();
      }
      const arrow = 'M0 0L5 28L11 21L17 32L23 28L16 18L26 17Z';
      path(arrow, '#041126', 3);
      path(arrow, white);
    });
  }
  function tile(x, y, w, draw) {
    layer(x, y, w/W, 1, () => {
      c.beginPath();
      c.roundRect(0, 0, W, H, 20);
      c.clip();
      draw();
    });
  }
  function library(t) {
    header(1);
    label('Latest videos', 30, 128, 32, white, 750);
    tile(518, 153, 275, () => rings(t, W/2, 'mic'));
    label('Behind the mic', 522, 339, 23);
    label('02:54', 522, 370, 19, '#93aec9');
    label('The sound of LM', 30, 449, 24);
    const zoom = ease(t, 6.08, 6.88);
    const enter = 1 - ease(t, 3.85, 4.72);
    const full = enter + zoom;
    tile(30*(1-full), 153*(1-full), mix(461, W, full), () => {
      if (enter) hero(t);
      else rings(t, W/2);
      layer(416, 234, 1, (1-zoom)*(1-enter), () => {
        dot(0, 0, 78, '#07142a');
        path('M-17 -29L30 0L-17 29Z', white);
      });
    });
    if (zoom > 0) {
      layer(0, 0, 1, zoom, () => {
        box(0, 318, W, 150, 0, gradient(0,318,0,468,'#00000000','#050917e8'));
        label('The sound of LM', 32, 372, 31, white, 750);
        box(34, 402, 764, 5, 2, '#ffffff60');
        const w = 764*(t+4)/84;
        box(34, 402, w, 5, 2, cyan);
        dot(34+w, 404, 8, white);
        path('M36 421h7v23h-7Z M48 421h7v23h-7Z', white);
        label('0:1' + Math.floor(t-6) + '  /  1:24', 74, 438, 19);
        path('M773 428v-7h8 M790 421h8v7 M798 437v7h-8 M781 444h-8v-7', white, 3);
      });
    }
    const p = ease(t, 4.6, 5.9);
    layer(0,0,1,ease(t,4.4,4.8)*(1-zoom), () => pointer(mix(675,266,p), mix(419,285,p), t-6.03));
  }
  function live(t) {
    header(2);
    tile(23, 99, 505, () => rings(t, W/2, 'live'));
    box(40, 115, 91, 35, 8, '#e62c55');
    dot(57, 132, 5, white);
    label('LIVE', 70, 140, 20, white, 800);
    label('Live from the studio', 24, 430, 32, white, 750);
    box(546, 99, 265, 340, 15, '#1b293c');
    label('Live chat', 566, 139, 25, white, 750);
    box(546, 156, 265, 1, 0, '#415269');
    const messages = [
      ['Mia', '#69f6db', 'Hi everyone!'],
      ['Noah', '#c5aeff', 'We’re live!'],
      ['You', '#74cfff', 'Love this!']
    ];
    const send = ease(t, 11.58, 11.88);
    messages.forEach(([name, color, message], i) => {
      const show = i === 2 ? send : ease(t, 8.7+i*.84, 9.12+i*.84);
      layer(566, 187 + 65*i + (1-show)*19, 1, show, () => {
        dot(8, -6, 7, color);
        label(name, 24, 0, 18, color, 750);
        label(message, 0, 26, 20, white, 500);
      });
    });
    box(559, 376, 238, 48, 11, '#091527');
    const draft = messages[2][2].slice(0, Math.floor(10*ease(t, 10, 11.12)));
    if (send || !draft) label('Message', 572, 407, 19, '#96abc4', 500);
    else label(draft, 572, 407, 19);
    path('M757 387L786 400L757 414L762 402L777 400L762 398Z', cyan);
    const p = ease(t, 10.65, 11.39), q = ease(t, 12.42, 13.4);
    pointer(mix(616+154*p, 706, q), mix(403, 43, q), t < 12 ? t-11.52 : t-13.47);
  }
  function news(t) {
    header(3);
    const slide = 32*(1-ease(t, 13.5, 14.2));
    layer(0, slide, 1, 1, () => {
      label('Latest news', 32, 141, 36, white, 750);
      box(32, 174, 768, 254, 18, '#1c293f');
      tile(51, 198, 365, () => rings(t, W/2, 'mic'));
      label('NEW VIDEO', 445, 239, 19, cyan, 800);
      label('Behind the mic', 445, 284, 33, white, 750);
      label('Tour the studio.', 445, 323, 23, '#c1d5ed', 500);
      label('Watch now  →', 445, 381, 23, '#57c6ff', 700);
    });
    const p = ease(t, 14.1, 15.57);
    pointer(mix(706, 570, p), mix(43, 376, p), t-15.67);
  }

  return {draw(seconds) {
    const t = seconds % 19.5;
    if (t < 3.85) hero(t);
    else if (t < 8.7) library(t);
    if (t >= 8.12 && t < 13.52) {
      const p = ease(t, 8.12, 8.7);
      layer(W*(1-p), 0, 1, 1, () => live(t));
    }
    if (t >= 13.52 && t < 16.5) news(t);
    if (t >= 15.72) {
      const p = ease(t, 15.72, 16.5);
      // Land on the exact opening pose for a seamless loop.
      layer(0, 0, 1, p, () => hero(t, true));
    }
  }};
}
