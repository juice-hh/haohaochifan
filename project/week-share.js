// Generates a 3:4 (900x1200) weekly food-sticker share image locally in the browser.
(() => {
  const stateStyle = {
    light: { bg: "#E6F4EC", ink: "#2E7A57", dot: "#4FAE84", label: "轻盈" },
    spirit: { bg: "#FFF3D9", ink: "#9A6A12", dot: "#E9A92B", label: "精神" },
    ok: { bg: "#F2F0EC", ink: "#6E6862", dot: "#B9B2A8", label: "一般" },
    sleepy: { bg: "#EEEAFC", ink: "#5B48B8", dot: "#8C7BE0", label: "犯困" },
    puffy: { bg: "#E6EFF9", ink: "#3A6FA3", dot: "#5E9AD6", label: "浮肿" },
    none: { bg: "#F6F4F0", ink: "#9E978E", dot: "#D6D1C9", label: "" }
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 3) {
    const lines = [];
    let current = "";
    for (const ch of String(text || "")) {
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = ch;
        if (lines.length >= maxLines) break;
      } else {
        current = next;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines;
  }

  function drawPill(ctx, x, y, text, bg, ink, font) {
    ctx.font = font;
    const tw = ctx.measureText(text).width;
    const w = tw + 34, h = 44;
    roundRect(ctx, x, y, w, h, 22);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + 17, y + h / 2 + 1);
    return w;
  }

  function renderCanvas(data, options) {
    const W = 900, H = 1200;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const font = '"PingFang SC", "Hiragino Sans GB", -apple-system, system-ui, sans-serif';
    const numFont = 'ui-rounded, "SF Pro Rounded", "PingFang SC", system-ui, sans-serif';

    // Warm cream background
    const grad = ctx.createLinearGradient(0, 0, W * 0.4, H);
    grad.addColorStop(0, "#FFFDF8");
    grad.addColorStop(1, "#F6F2E9");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle soft glow accents
    ctx.save();
    ctx.globalAlpha = 0.28;
    const g1 = ctx.createRadialGradient(W - 120, 120, 20, W - 120, 120, 280);
    g1.addColorStop(0, "#D8CEFA"); g1.addColorStop(1, "rgba(216,206,250,0)");
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);
    ctx.restore();

    const pad = 56;
    // Top brand + week range
    ctx.textBaseline = "alphabetic";
    ctx.font = "800 26px " + font;
    ctx.fillStyle = "#7A66E0";
    ctx.fillText("好好吃饭 · 一周食记", pad, 92);
    ctx.font = "700 24px " + numFont;
    ctx.fillStyle = "#948D84";
    const rangeW = ctx.measureText(data.weekLabel).width;
    ctx.fillText(data.weekLabel, W - pad - rangeW, 92);

    // Main headline
    ctx.font = "900 58px " + font;
    ctx.fillStyle = "#2A2633";
    if (data.goodDays > 0) {
      const lead = "这周有 ";
      ctx.fillText(lead, pad, 178);
      const leadW = ctx.measureText(lead).width;
      ctx.fillStyle = "#2E7A57";
      ctx.fillText(data.goodDays + " 天" + data.goodWord, pad + leadW, 178);
    } else {
      ctx.fillText("这周记了 " + data.totalMeals + " 餐", pad, 178);
    }

    // Summary pills
    const pills = [
      { text: "记了 " + data.totalMeals + " 餐", bg: "#E3F3EA", ink: "#2E7A57" }
    ];
    if (data.totalMove > 0) pills.push({ text: "动了 " + data.totalMove + " 分钟", bg: "#FFF3D6", ink: "#9A6A12" });
    if (options.kcal && data.avgKcal !== null) pills.push({ text: "日均 " + data.avgKcal.toLocaleString("en-US") + " kcal", bg: "#ECE8FB", ink: "#5B48B8" });
    if (options.weight && data.weightText) pills.push({ text: "体重 " + data.weightText, bg: "#E3F3EA", ink: "#2E7A57" });
    if (options.period && data.periodText) pills.push({ text: data.periodText, bg: "#FCE6EC", ink: "#B23F5E" });

    let px = pad, py = 212;
    for (const pill of pills) {
      ctx.font = "700 23px " + font;
      const needed = ctx.measureText(pill.text).width + 34;
      if (px + needed > W - pad) { px = pad; py += 56; }
      px += drawPill(ctx, px, py, pill.text, pill.bg, pill.ink, "700 23px " + font) + 12;
    }

    // 7-day state-tinted sticker columns
    const calTop = py + 84;
    const calH = options.finding && data.findingText ? 488 : 570;
    const gap = 12;
    const colW = (W - pad * 2 - gap * 6) / 7;
    const domCols = [...document.querySelectorAll(".week-calendar-day")];

    data.days.forEach((day, i) => {
      const cx = pad + i * (colW + gap);
      const st = stateStyle[day.state] || stateStyle.none;
      roundRect(ctx, cx, calTop, colW, calH, 28);
      ctx.fillStyle = st.bg;
      ctx.fill();

      // State dot badge
      ctx.beginPath();
      ctx.arc(cx + colW / 2, calTop + 34, 15, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      if (day.state !== "none") {
        ctx.beginPath();
        ctx.arc(cx + colW / 2, calTop + 34, 8, 0, Math.PI * 2);
        ctx.fillStyle = st.dot;
        ctx.fill();
      }

      // Draw real rendered food sticker canvases from the week strip DOM
      const domDay = domCols[i];
      const stickerCanvases = domDay ? [...domDay.querySelectorAll(".week-stack-item food-sticker canvas")] : [];
      const fallbackImg = domDay ? domDay.querySelector(".week-original-photo") : null;
      const stackTop = calTop + 72;
      const stackAreaH = calH - 166;
      const maxStickers = Math.min(3, stickerCanvases.length);

      if (maxStickers > 0) {
        const stepY = maxStickers > 1 ? Math.min(92, (stackAreaH - 94) / (maxStickers - 1)) : 0;
        const baseY = stackTop + (stackAreaH - (94 + stepY * (maxStickers - 1))) / 2;
        for (let j = maxStickers - 1; j >= 0; j--) {
          const sc = stickerCanvases[j];
          if (!sc.width || !sc.height) continue;
          const size = 94;
          const ratio = Math.min(size / sc.width, size / sc.height);
          const dw = sc.width * ratio, dh = sc.height * ratio;
          const drawX = cx + colW / 2 + (j % 2 === 1 ? 6 : j % 2 === 0 && maxStickers > 1 ? -4 : 0);
          const drawY = baseY + j * stepY + size / 2;
          ctx.save();
          ctx.translate(drawX, drawY);
          ctx.rotate((j === 0 ? -4 : j === 1 ? 6 : -5) * Math.PI / 180);
          ctx.drawImage(sc, -dw / 2, -dh / 2, dw, dh);
          ctx.restore();
        }
      } else if (fallbackImg && fallbackImg.complete && fallbackImg.naturalWidth > 0) {
        const r = 38, imgX = cx + colW / 2, imgY = stackTop + stackAreaH / 2;
        ctx.save();
        ctx.beginPath(); ctx.arc(imgX, imgY, r + 4, 0, Math.PI * 2);
        ctx.fillStyle = "#FFFFFF"; ctx.fill();
        ctx.beginPath(); ctx.arc(imgX, imgY, r, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(fallbackImg, imgX - r, imgY - r, r * 2, r * 2);
        ctx.restore();
      } else if (day.mealCount > 0) {
        const badgeW = colW - 18, badgeH = 38;
        roundRect(ctx, cx + 9, stackTop + stackAreaH / 2 - badgeH / 2, badgeW, badgeH, 14);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.font = "700 18px " + font;
        ctx.fillStyle = "#5B48B8";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(day.mealCount + " 餐", cx + colW / 2, stackTop + stackAreaH / 2 + 1);
      }

      // Weekday & date at bottom of column
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.font = "700 22px " + font;
      ctx.fillStyle = st.ink;
      ctx.fillText(day.wd, cx + colW / 2, calTop + calH - 52);
      ctx.font = "800 24px " + numFont;
      ctx.fillStyle = day.state === "none" ? "#9E978E" : "#2A2633";
      ctx.fillText(day.dateNum, cx + colW / 2, calTop + calH - 22);
      ctx.textAlign = "left";
    });

    // Weekly finding card (optional)
    if (options.finding && data.findingText) {
      const cardY = calTop + calH + 34;
      const cardH = 152;
      roundRect(ctx, pad, cardY, W - pad * 2, cardH, 32);
      ctx.fillStyle = "#FFFFFF";
      ctx.shadowColor = "rgba(60, 45, 30, 0.06)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      ctx.fill();
      ctx.shadowColor = "transparent";

      ctx.font = "800 22px " + font;
      ctx.fillStyle = "#2E7A57";
      ctx.fillText("这周的发现", pad + 32, cardY + 48);

      ctx.font = "700 26px " + font;
      ctx.fillStyle = "#2A2633";
      const lines = wrapLines(ctx, data.findingText, W - pad * 2 - 64, 2);
      lines.forEach((line, idx) => ctx.fillText(line, pad + 32, cardY + 92 + idx * 38));
    }

    // Footer
    const footY = H - 68;
    ctx.strokeStyle = "#E6E0D6";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pad, footY - 32); ctx.lineTo(W - pad, footY - 32); ctx.stroke();
    ctx.font = "700 22px " + font;
    ctx.fillStyle = "#9E978E";
    ctx.fillText("好好吃饭，才能好好生活", pad, footY + 6);
    ctx.font = "700 22px " + numFont;
    const tag = "haohaochifan";
    ctx.fillText(tag, W - pad - ctx.measureText(tag).width, footY + 6);

    return canvas;
  }

  async function saveCanvas(canvas, weekStart) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const file = new File([blob], "好好吃饭-本周食记-" + weekStart + ".png", { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "好好吃饭 · 一周食记" });
        return "shared";
      }
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    return "downloaded";
  }

  function open(data) {
    return JournalUI.openSheet({
      title: "存成本周食记图",
      description: "默认隐藏体重和经期，发小红书或朋友圈更安心",
      className: "rb-sheet rb-share",
      render(sheet, close) {
        const opts = {
          finding: Boolean(data.findingText),
          kcal: false,
          weight: false,
          period: false
        };
        const rows = [
          data.findingText ? ["finding", "本周发现", "带上一条这周最明显的身体规律"] : null,
          data.avgKcal !== null ? ["kcal", "显示日均热量", "默认不显示数字，保持轻松感"] : null,
          data.weightText ? ["weight", "显示体重变化", "例如「体重 " + data.weightText + "」"] : null,
          data.periodText ? ["period", "显示经期标记", "敏感隐私，默认隐藏"] : null
        ].filter(Boolean);

        const list = document.createElement("div");
        list.className = "share-opt-list";
        for (const [key, title, desc] of rows) {
          const row = document.createElement("div");
          row.className = "share-opt-row";
          const text = document.createElement("span");
          const strong = document.createElement("strong"); strong.textContent = title;
          const small = document.createElement("small"); small.textContent = desc;
          text.append(strong, small);
          const sw = document.createElement("button");
          sw.type = "button";
          sw.className = "app-switch";
          sw.setAttribute("role", "switch");
          sw.setAttribute("aria-label", title);
          sw.setAttribute("aria-checked", String(opts[key]));
          sw.onclick = () => {
            opts[key] = !opts[key];
            sw.setAttribute("aria-checked", String(opts[key]));
          };
          row.append(text, sw);
          list.append(row);
        }

        const status = document.createElement("p");
        status.className = "rb-error";
        status.setAttribute("role", "status");

        const submit = document.createElement("button");
        submit.type = "button";
        submit.className = "app-sheet-confirm";
        submit.textContent = "生成并存成图片";
        submit.onclick = async () => {
          submit.disabled = true;
          submit.textContent = "正在生成图片…";
          try {
            const canvas = renderCanvas(data, opts);
            const result = await saveCanvas(canvas, data.weekStart);
            close(result);
          } catch {
            submit.disabled = false;
            submit.textContent = "生成并存成图片";
            status.textContent = "暂时没能生成图片，请重试。";
          }
        };

        sheet.append(list, status, submit);
        return submit;
      }
    });
  }

  window.WeekShare = { open, renderCanvas };
})();
