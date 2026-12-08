// Bottom sheets for the record book: exercise, meal feelings and a note for the day.
(() => {
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const icon = (name, size = 18) => {
    const node = el("hh-icon");
    node.setAttribute("name", name);
    node.setAttribute("size", String(size));
    return node;
  };
  const button = (text, className, onClick) => {
    const node = el("button", className, text);
    node.type = "button";
    node.onclick = onClick;
    return node;
  };
  const typeIcon = { aerobic: "walk", strength: "dumbbell", stretch: "stretch" };

  function exercise(date) {
    return JournalUI.openSheet({ title: "记一次运动", className: "rb-sheet rb-exercise", render(sheet, close) {
      let type = "aerobic", minutes = 15, picked = new Set(), error = el("p", "rb-error");
      const now = date === Journal.today ? Journal.clock(Journal.nowMinutes()) : Journal.shortDate(date);
      const when = el("span", "rb-when", (date === Journal.today ? "今天 " : "") + now);
      sheet.querySelector("h2").after(when);
      error.setAttribute("role", "alert");
      const save = (entry) => {
        try { Journal.addExercise(date, entry); close(true); }
        catch (failure) { error.textContent = failure.message; }
      };

      sheet.append(el("p", "rb-label", "常用 点一下就记好"));
      const quick = el("div", "rb-quick");
      for (const item of Journal.quickExercises) {
        const tile = button("", "rb-quick-item", () => save(item));
        tile.append(el("span", "rb-quick-icon", ""), el("strong", "", item.label), el("small", "", item.minutes + " 分钟"));
        tile.firstChild.append(icon(typeIcon[item.type], 16));
        tile.firstChild.dataset.type = item.type;
        tile.setAttribute("aria-label", "记一次" + item.label + " " + item.minutes + " 分钟");
        quick.append(tile);
      }
      sheet.append(quick, el("p", "rb-label", "哪一种"));

      const types = el("div", "rb-types");
      const presets = el("div", "rb-presets");
      const custom = [];
      const drawPresets = () => {
        const labels = [...Journal.exerciseTypes.find((item) => item.id === type).presets, ...custom];
        const chips = labels.map((label) => {
          const chip = button(label, "rb-chip", () => {
            picked.has(label) ? picked.delete(label) : picked.add(label);
            chip.setAttribute("aria-pressed", String(picked.has(label)));
          });
          chip.setAttribute("aria-pressed", String(picked.has(label)));
          return chip;
        });
        // "+ 其他" turns into a short text field for anything not in the list.
        const other = button("+ 其他", "rb-chip rb-chip--other", () => {
          const input = el("input", "rb-other-input");
          input.maxLength = 12; input.placeholder = "比如 爬楼梯"; input.setAttribute("aria-label", "其他运动");
          const commit = () => { const value = input.value.trim(); if (value) { custom.push(value); picked.add(value); } drawPresets(); };
          input.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); commit(); } });
          input.addEventListener("blur", commit);
          other.replaceWith(input); input.focus();
        });
        presets.replaceChildren(...chips, other);
      };
      for (const item of Journal.exerciseTypes) {
        const tile = button("", "rb-type", () => {
          type = item.id; picked = new Set();
          types.querySelectorAll(".rb-type").forEach((node) => node.setAttribute("aria-pressed", String(node === tile)));
          drawPresets();
        });
        tile.dataset.type = item.id;
        tile.setAttribute("aria-pressed", String(item.id === type));
        tile.append(icon(typeIcon[item.id], 24), el("strong", "", item.label), el("small", "", item.hint));
        types.append(tile);
      }
      drawPresets();
      sheet.append(types, presets, el("p", "rb-label", "多久"));

      const duration = el("div", "rb-duration");
      const value = el("strong", "", "");
      const chips = el("div", "rb-duration-chips");
      const draw = () => {
        value.replaceChildren(String(minutes), el("small", "", "分钟"));
        chips.querySelectorAll("button").forEach((node) => node.setAttribute("aria-pressed", String(Number(node.dataset.minutes) === minutes)));
      };
      const step = (delta) => { minutes = Math.min(600, Math.max(5, minutes + delta)); draw(); };
      const stepper = el("div", "rb-stepper");
      const less = button("−", "", () => step(-5)); less.setAttribute("aria-label", "少 5 分钟");
      const more = button("+", "", () => step(5)); more.setAttribute("aria-label", "多 5 分钟");
      stepper.append(less, value, more);
      for (const amount of [10, 15, 30]) {
        const chip = button(String(amount), "", () => { minutes = amount; draw(); });
        chip.dataset.minutes = String(amount);
        chip.setAttribute("aria-label", amount + " 分钟");
        chips.append(chip);
      }
      draw();
      duration.append(stepper, chips);
      const hint = el("p", "rb-hint");
      hint.append(icon("bulb", 16), el("span", "", "不用专门找时间。动感单车把阻力调高、爬楼梯、靠墙深蹲，都算力量。"));
      const submit = button("记下来", "app-sheet-confirm", () => save({ type, minutes, label: [...picked].join(" ") }));
      sheet.append(duration, hint, error, submit);
      return submit;
    } });
  }

  function feelings(meal) {
    return JournalUI.openSheet({ title: "这顿吃得怎么样", description: "可以多选，之后也能改", className: "rb-sheet", render(sheet, close) {
      const chosen = new Set(Journal.feelingsFor(meal.id));
      const chips = el("div", "rb-presets rb-feelings");
      for (const item of Journal.mealFeelings) {
        const chip = button(item.label, "rb-chip", () => {
          chosen.has(item.id) ? chosen.delete(item.id) : chosen.add(item.id);
          chip.setAttribute("aria-pressed", String(chosen.has(item.id)));
        });
        chip.dataset.tone = item.tone;
        chip.setAttribute("aria-pressed", String(chosen.has(item.id)));
        chips.append(chip);
      }
      const submit = button("好了", "app-sheet-confirm", () => {
        try { Journal.saveFeelings(meal.id, [...chosen]); close(true); } catch { close(false); }
      });
      sheet.append(chips, submit, button("取消", "app-sheet-cancel", () => close(false)));
      return submit;
    } });
  }

  function note(date) {
    return JournalUI.openSheet({ title: "写给今天的一句话", className: "rb-sheet", render(sheet, close) {
      const area = el("textarea", "rb-note");
      area.value = Journal.noteOn(date);
      area.maxLength = 500;
      area.rows = 4;
      area.placeholder = "比如：午饭清淡，下午一点都不困。";
      area.setAttribute("aria-label", "写给今天的一句话");
      const submit = button("保存", "app-sheet-confirm", () => {
        try { Journal.saveNote(date, area.value); close(true); } catch { close(false); }
      });
      sheet.append(area, submit, button("取消", "app-sheet-cancel", () => close(false)));
      return area;
    } });
  }

  function customState(date) {
    return JournalUI.openSheet({ title: "自定义这天感觉", description: "写一个自己的词，最多 6 个字", className: "rb-sheet rb-custom-state", render(sheet, close) {
      const existing = Journal.customStateOn(date);
      const fallback = existing ?? Journal.lastCustomState();
      let tone = fallback?.tone ?? "light";
      const input = el("input", "rb-custom-input");
      input.type = "text";
      input.maxLength = 6;
      input.value = existing?.label ?? "";
      input.placeholder = fallback?.label ? "比如 " + fallback.label : "比如 充实、微醺、元气";
      input.setAttribute("aria-label", "自定义感受");
      const tones = el("div", "rb-tone-grid");
      for (const item of Journal.stateTones) {
        const chip = button("", "rb-tone-chip", () => {
          tone = item.id;
          tones.querySelectorAll("button").forEach((node) => node.setAttribute("aria-pressed", String(node === chip)));
        });
        chip.dataset.tone = item.id;
        chip.setAttribute("aria-pressed", String(item.id === tone));
        chip.append(icon(item.icon, 16), el("span", "", item.label));
        tones.append(chip);
      }
      const error = el("p", "rb-error");
      error.setAttribute("role", "alert");
      const commit = () => {
        const value = input.value.trim();
        if (!value) { error.textContent = "先写个简短的词吧，比如「充实」"; input.focus(); return; }
        try { Journal.saveCustomState(date, value, tone); close(true); }
        catch (failure) { error.textContent = failure.message || "暂时没能保存"; }
      };
      input.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); commit(); } });
      const submit = button("记下来", "app-sheet-confirm", commit);
      const nodes = [input, el("p", "rb-label", "选一个柔和底色"), tones, error, submit];
      if (existing) {
        nodes.push(button("清除自定义", "app-sheet-cancel", () => {
          try { Journal.saveCustomState(date, ""); close(true); } catch { close(false); }
        }));
      } else {
        nodes.push(button("取消", "app-sheet-cancel", () => close(false)));
      }
      sheet.append(...nodes);
      return input;
    } });
  }

  function weight(date) {
    const targetDate = date && date <= Journal.today ? date : Journal.today;
    const isToday = targetDate === Journal.today;
    const title = isToday ? "记体重" : "补记体重";
    const saved = Journal.savedWeight(targetDate);
    const previous = Journal.previousWeight(targetDate);
    const goalWeight = Journal.readGoal().weight;
    const dateSub = Journal.shortDate(targetDate) + " · " + Journal.dayName(targetDate);

    // Collect up to 6 recent historical weigh-ins before targetDate for the light trend curve.
    const history = [];
    for (let i = 13; i >= 1; i--) {
      const d = Journal.addDays(targetDate, -i);
      const val = Journal.savedWeight(d);
      if (val !== null) history.push({ date: d, label: Number(d.slice(5, 7)) + "." + d.slice(8, 10), w: val });
    }
    if (!history.length && previous) {
      history.push({
        date: previous.date,
        label: Number(previous.date.slice(5, 7)) + "." + previous.date.slice(8, 10),
        w: previous.weight
      });
    }
    const recentHist = history.slice(-6);

    return JournalUI.openSheet({ title, className: "rb-sheet rb-weight", render(sheet, close) {
      let unit = "kg";
      let mode = saved !== null || previous !== null ? "quick" : "keypad";
      const initialKg = saved ?? previous?.weight ?? null;
      let draft = initialKg !== null ? Journal.formatWeight(initialKg) : "";
      let errorText = "";

      const aura = el("div", "rb-w-aura");
      aura.setAttribute("aria-hidden", "true");
      sheet.prepend(aura);

      const h2 = sheet.querySelector("h2");
      const head = el("div", "rb-w-head");
      const headLeft = el("div", "rb-w-head-left");
      const badge = el("span", "rb-w-badge");
      badge.append(icon("weight", 15));
      const titleBox = el("div", "rb-w-title-box");
      const sub = el("span", "rb-w-sub", dateSub);
      titleBox.append(h2, sub);
      headLeft.append(badge, titleBox);

      const headRight = el("div", "rb-w-head-right");
      const unitSeg = el("div", "rb-w-unit");
      const kgBtn = button("kg", "", () => switchUnit("kg"));
      const jinBtn = button("斤", "", () => switchUnit("jin"));
      unitSeg.append(kgBtn, jinBtn);
      const closeBtn = button("", "rb-w-close", () => close(false));
      closeBtn.setAttribute("aria-label", "关闭");
      closeBtn.append(icon("close", 14));
      headRight.append(unitSeg, closeBtn);
      head.append(headLeft, headRight);

      const body = el("div", "rb-w-body");
      const footer = el("div", "rb-w-foot");
      sheet.append(head, body, footer);

      const parseDraftKg = () => {
        const cleaned = draft.trim();
        if (!cleaned) return null;
        const num = Number(cleaned);
        if (!Number.isFinite(num) || num <= 0) return null;
        const kgVal = unit === "kg" ? num : num / 2;
        return Journal.parseWeight(kgVal.toFixed(2));
      };

      const switchUnit = (nextUnit) => {
        if (unit === nextUnit) return;
        const kg = parseDraftKg();
        unit = nextUnit;
        if (kg !== null) {
          draft = unit === "kg" ? Journal.formatWeight(kg) : ((kg / 100) * 2).toFixed(1);
        }
        errorText = "";
        render();
      };

      const nudge = (deltaHundredths) => {
        const cur = parseDraftKg() ?? previous?.weight ?? 5200;
        const step = unit === "kg" ? deltaHundredths : Math.round(deltaHundredths / 2);
        const next = Math.min(Journal.weightLimits.max, Math.max(Journal.weightLimits.min, cur + step));
        draft = unit === "kg" ? Journal.formatWeight(next) : ((next / 100) * 2).toFixed(1);
        errorText = "";
        render();
      };

      const pressKey = (k) => {
        errorText = "";
        if (k === "del") {
          draft = draft.slice(0, -1);
        } else if (k === ".") {
          if (!draft.includes(".")) draft = (draft || "0") + ".";
        } else {
          if (draft === "0") draft = k;
          else if (draft.includes(".") && draft.split(".")[1].length >= 2) return;
          else if (!draft.includes(".") && draft.length >= 3) return;
          else draft += k;
        }
        render();
      };

      const commitSave = () => {
        const kg = parseDraftKg();
        if (kg === null) {
          errorText = unit === "kg" ? "请输入 0.1 到 500 kg 之间的体重" : "请输入有效的体重数值";
          render();
          return;
        }
        try {
          Journal.saveWeight(targetDate, kg);
          close(true);
        } catch (err) {
          errorText = err?.message || "暂时没能保存，请重试";
          render();
        }
      };

      const buildCurveSVG = (liveKg, mini) => {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        const w = mini ? 112 : 326;
        const h = mini ? 36 : 82;
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        svg.setAttribute("class", mini ? "rb-w-mini-svg" : "rb-w-curve-svg");
        svg.setAttribute("aria-hidden", "true");

        const pts = [...recentHist];
        if (liveKg !== null) pts.push({ label: isToday ? "今天" : "这天", w: liveKg, today: true });

        if (pts.length < 2) {
          svg.innerHTML = mini
            ? `<path d="M 8 22 C 36 22, 68 14, 104 14" fill="none" stroke="#DDD6EC" stroke-width="2" stroke-dasharray="3 4" stroke-linecap="round"/><circle cx="104" cy="14" r="3.4" fill="#FFFFFF" stroke="#B9ACEE" stroke-width="1.8"/>`
            : `<path d="M 16 46 C 90 44, 145 28, 210 34 C 255 38, 285 22, 310 20" fill="none" stroke="#DFD8EE" stroke-width="2" stroke-dasharray="4 5" stroke-linecap="round"/><circle cx="310" cy="20" r="4.2" fill="#FFFFFF" stroke="#B9ACEE" stroke-width="2"/>`;
          return svg;
        }

        const vals = pts.map((p) => p.w);
        const minV = Math.min(...vals) - 20;
        const maxV = Math.max(...vals) + 20;
        const span = Math.max(40, maxV - minV);
        const padX = mini ? 6 : 18;
        const topY = mini ? 6 : 14;
        const plotH = mini ? 22 : 44;

        const coords = pts.map((p, idx) => ({
          ...p,
          x: padX + (idx / (pts.length - 1)) * (w - padX * 2),
          y: topY + (1 - (p.w - minV) / span) * plotH
        }));

        let line = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
        for (let i = 1; i < coords.length; i++) {
          const cx = ((coords[i - 1].x + coords[i].x) / 2).toFixed(1);
          line += ` C ${cx} ${coords[i - 1].y.toFixed(1)}, ${cx} ${coords[i].y.toFixed(1)}, ${coords[i].x.toFixed(1)} ${coords[i].y.toFixed(1)}`;
        }
        const last = coords.at(-1);
        const idSuffix = mini ? "Mini" : "Full";

        if (mini) {
          svg.innerHTML = `
            <defs>
              <linearGradient id="rbWLine${idSuffix}" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#C5B9F2"/>
                <stop offset="100%" stop-color="#66BC8E"/>
              </linearGradient>
            </defs>
            <path d="${line}" fill="none" stroke="url(#rbWLine${idSuffix})" stroke-width="2" stroke-linecap="round"/>
            <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="3.6" fill="#7A66E0" stroke="#FFFFFF" stroke-width="1.6"/>
          `;
        } else {
          const baseY = topY + plotH + 6;
          const area = `${line} L ${last.x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`;
          const dotColor = previous && liveKg !== null && liveKg < previous.weight ? "#5EB88A" : "#7A66E0";
          svg.innerHTML = `
            <defs>
              <linearGradient id="rbWArea${idSuffix}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#8B72EC" stop-opacity="0.14"/>
                <stop offset="100%" stop-color="#66BC8E" stop-opacity="0"/>
              </linearGradient>
              <linearGradient id="rbWLine${idSuffix}" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#B9ACEF"/>
                <stop offset="55%" stop-color="#8A72EB"/>
                <stop offset="100%" stop-color="#5EB88A"/>
              </linearGradient>
            </defs>
            <path d="${area}" fill="url(#rbWArea${idSuffix})"/>
            <path d="${line}" fill="none" stroke="url(#rbWLine${idSuffix})" stroke-width="2.2" stroke-linecap="round"/>
            ${coords.slice(0, -1).map((c) => `
              <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="2.6" fill="#FFFFFF" stroke="#B6A8EE" stroke-width="1.6"/>
              <text x="${c.x.toFixed(1)}" y="${h - 3}" text-anchor="middle" font-size="10" font-weight="600" fill="#B2ABB9">${c.label}</text>
            `).join("")}
            <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="9" fill="${dotColor}" fill-opacity="0.16"/>
            <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="4.2" fill="${dotColor}" stroke="#FFFFFF" stroke-width="2"/>
            <text x="${last.x.toFixed(1)}" y="${h - 3}" text-anchor="middle" font-size="10" font-weight="700" fill="#5B48B8">${last.label}</text>
          `;
        }
        return svg;
      };

      const render = () => {
        kgBtn.setAttribute("aria-pressed", String(unit === "kg"));
        jinBtn.setAttribute("aria-pressed", String(unit === "jin"));

        const liveKg = parseDraftKg();
        const diff = previous && liveKg !== null ? liveKg - previous.weight : null;

        if (diff !== null && diff < 0) aura.dataset.tone = "down";
        else if (diff !== null && diff > 0) aura.dataset.tone = "up";
        else aura.dataset.tone = "calm";

        const deltaText = diff === null
          ? (previous ? "上次 " + Journal.formatWeight(previous.weight) + " kg" : "首次记录")
          : diff === 0 ? "与上次持平"
          : (diff < 0 ? "↓ " : "↑ ") + Journal.formatWeight(Math.abs(diff)) + " kg";
        const deltaTone = diff !== null && diff < 0 ? "good" : diff !== null && diff > 0 ? "up" : "plain";
        const altText = liveKg !== null
          ? (unit === "kg" ? ((liveKg / 100) * 2).toFixed(1) + " 斤" : Journal.formatWeight(liveKg) + " kg")
          : "输入当天体重";

        body.replaceChildren();
        footer.replaceChildren();

        if (mode === "quick") {
          const hero = el("div", "rb-w-hero");
          const left = el("div", "rb-w-readout");
          const numBtn = button("", "rb-w-num-btn", () => { mode = "keypad"; render(); });
          numBtn.setAttribute("aria-label", "点击修改体重数字");
          const dispVal = liveKg !== null
            ? (unit === "kg" ? Journal.formatWeight(liveKg) : ((liveKg / 100) * 2).toFixed(1))
            : "0.00";
          const [intPart, decPart] = dispVal.split(".");
          numBtn.append(
            el("span", "rb-w-int", intPart),
            el("span", "rb-w-dec", decPart !== undefined ? "." + decPart : ""),
            el("span", "rb-w-unit-lbl", unit === "kg" ? "kg" : "斤")
          );
          const metaRow = el("div", "rb-w-meta");
          const deltaPill = el("span", "rb-w-delta", deltaText);
          deltaPill.dataset.tone = deltaTone;
          metaRow.append(deltaPill, el("span", "rb-w-alt", altText));
          left.append(numBtn, metaRow);

          const editPill = button("点数字手输", "rb-w-edit-pill", () => { mode = "keypad"; render(); });
          hero.append(left, editPill);

          const curveBox = el("div", "rb-w-curve-box");
          const curveHead = el("div", "rb-w-curve-head");
          const refParts = [];
          if (previous) refParts.push("上次 " + Journal.formatWeight(previous.weight));
          if (goalWeight !== null) refParts.push("目标 " + Journal.formatWeight(goalWeight));
          curveHead.append(
            el("span", "", recentHist.length ? "近 14 天走势" : "体重趋势"),
            el("span", "", refParts.join(" · ") || "记满 2 次自动绘线")
          );
          curveBox.append(curveHead, buildCurveSVG(liveKg, false));
          body.append(hero, curveBox);

          const nudges = el("div", "rb-w-nudges");
          const stepGroup = el("div", "rb-w-step-group");
          const minusBtn = button("− 0.1", "rb-w-nudge", () => nudge(-10));
          minusBtn.setAttribute("aria-label", "减 0.1");
          const plusBtn = button("+ 0.1", "rb-w-nudge", () => nudge(10));
          plusBtn.setAttribute("aria-label", "加 0.1");
          stepGroup.append(minusBtn, plusBtn);
          nudges.append(stepGroup);
          if (previous) {
            const reuseLabel = unit === "kg"
              ? "沿用上次 " + Journal.formatWeight(previous.weight)
              : "沿用上次 " + ((previous.weight / 100) * 2).toFixed(1);
            nudges.append(button(reuseLabel, "rb-w-nudge rb-w-nudge--muted", () => {
              draft = unit === "kg" ? Journal.formatWeight(previous.weight) : ((previous.weight / 100) * 2).toFixed(1);
              errorText = "";
              render();
            }));
          }
          footer.append(nudges);
        } else {
          // Keypad mode: compact top readout + inline mini sparkline + warm soft keypad
          const compact = el("div", "rb-w-compact");
          const left = el("div", "rb-w-compact-left");
          const numRow = el("div", "rb-w-compact-num");
          const valSpan = el("span", "rb-w-typed" + (draft ? "" : " is-empty"), draft || (unit === "kg" ? "52.0" : "104.0"));
          const caret = el("span", "rb-w-caret");
          caret.setAttribute("aria-hidden", "true");
          numRow.append(valSpan, caret, el("span", "rb-w-unit-lbl", unit === "kg" ? "kg" : "斤"));
          const metaLine = el("div", "rb-w-compact-meta", liveKg !== null ? `${deltaText} · ${altText}` : "输入当天体重数字");
          metaLine.dataset.tone = liveKg !== null ? deltaTone : "plain";
          left.append(numRow, metaLine);

          const right = el("div", "rb-w-compact-right");
          right.append(buildCurveSVG(liveKg, true));
          if (previous || recentHist.length) {
            const toggleBtn = button("看走势", "rb-w-mini-toggle", () => { mode = "quick"; render(); });
            right.append(toggleBtn);
          } else {
            right.append(el("span", "rb-w-mini-sub", "记下后生成曲线"));
          }
          compact.append(left, right);
          body.append(compact);

          const pad = el("div", "rb-w-keypad");
          const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];
          for (const k of keys) {
            const btn = button(k === "." ? "·" : k === "del" ? "" : k, "rb-w-key" + (k === "del" ? " rb-w-key--del" : ""), () => pressKey(k));
            if (k === "del") {
              btn.setAttribute("aria-label", "删除");
              btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 6H9l-6 6 6 6h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1z"/><path d="M12 10l4 4m0-4l-4 4"/></svg>`;
            } else if (k === ".") {
              btn.setAttribute("aria-label", "小数点");
            }
            pad.append(btn);
          }
          footer.append(pad);
        }

        if (errorText) {
          const err = el("p", "rb-error", errorText);
          err.setAttribute("role", "alert");
          footer.append(err);
        }

        const saveBtn = button("", "rb-w-save", commitSave);
        saveBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>${isToday ? "记下今天体重" : "记下体重"}</span>`;
        footer.append(saveBtn);
      };

      sheet.addEventListener("keydown", (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key >= "0" && event.key <= "9") {
          event.preventDefault();
          if (mode !== "keypad") { mode = "keypad"; draft = ""; }
          pressKey(event.key);
        } else if (event.key === "." || event.key === ",") {
          event.preventDefault();
          if (mode !== "keypad") mode = "keypad";
          pressKey(".");
        } else if (event.key === "Backspace") {
          event.preventDefault();
          if (mode !== "keypad") mode = "keypad";
          pressKey("del");
        } else if (event.key === "Enter") {
          event.preventDefault();
          commitSave();
        }
      });

      render();
      return closeBtn;
    } });
  }

  function stickerMood({ mealId, foodIndex, name }) {
    const key = "hhcf-meal-v2:" + mealId;
    let meal = null;
    try { meal = JSON.parse(localStorage.getItem(key) || "null"); } catch {}
    if (!meal || !Array.isArray(meal.foods) || !meal.foods[foodIndex]) return Promise.resolve(false);
    const targetFood = meal.foods[foodIndex];
    const dishName = name || targetFood.name || "餐品";

    return JournalUI.openSheet({ title: dishName, className: "rb-sheet rb-sticker-mood", render(sheet, close) {
      let mood = targetFood.mood || null;
      let note = targetFood.note || "";

      const aura = el("div", "rb-sm-aura");
      aura.setAttribute("aria-hidden", "true");
      sheet.prepend(aura);

      const h2 = sheet.querySelector("h2");
      const head = el("div", "rb-sm-head");
      const closeBtn = button("", "rb-w-close", () => close(false));
      closeBtn.setAttribute("aria-label", "关闭");
      closeBtn.append(icon("close", 14));
      head.append(h2, closeBtn);

      const bubbleShell = el("div", "rb-sm-bubble-shell");
      const bubble = el("div", "rb-sm-bubble");
      const input = el("input", "rb-sm-input");
      input.type = "text";
      input.maxLength = 24;
      input.value = note;
      input.placeholder = "给「" + dishName + "」加一句小气泡…";
      input.setAttribute("aria-label", "贴纸气泡描述");
      const clearBtn = button("×", "rb-sm-clear", () => { note = ""; input.value = ""; sync(); input.focus(); });
      clearBtn.setAttribute("aria-label", "清除气泡");
      bubble.append(input, clearBtn);
      bubbleShell.append(bubble);

      const dock = el("div", "rb-sm-dock");
      dock.setAttribute("role", "group");
      dock.setAttribute("aria-label", "选择贴纸心情");
      const moodBtns = FoodStickers.moods.map((m) => {
        const b = button("", "rb-sm-react", () => {
          mood = mood === m.id ? null : m.id;
          sync();
        });
        b.dataset.mood = m.id;
        b.setAttribute("aria-label", m.label);
        b.title = m.label;
        b.append(icon(m.icon, 22));
        dock.append(b);
        return b;
      });

      const moodLabel = el("p", "rb-sm-mood-label");

      const sparks = el("div", "rb-sm-sparks");
      for (const text of FoodStickers.quickNotes) {
        sparks.append(button(text, "rb-sm-spark", () => { note = text; input.value = text; sync(); }));
      }

      const save = () => {
        try {
          const ok = Journal.updateFoodMeta(mealId, foodIndex, { mood, note: input.value });
          close(Boolean(ok));
        } catch {
          close(false);
        }
      };

      const saveBtn = button("贴好了", "rb-w-save", save);

      const sync = () => {
        const m = FoodStickers.moodById(mood);
        aura.style.background = m ? m.aura : "radial-gradient(ellipse 80% 60% at 50% 10%, rgba(169, 150, 242, 0.14), transparent 68%)";
        bubble.dataset.empty = String(!input.value.trim());
        clearBtn.style.display = input.value ? "inline-flex" : "none";
        moodLabel.textContent = m ? "当前心情：" + m.label : "点一下选个小挂件（可不选）";
        moodBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mood === mood)));
      };

      input.addEventListener("input", () => { note = input.value; sync(); });
      input.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); save(); } });

      sheet.append(head, bubbleShell, dock, moodLabel, sparks, saveBtn);
      sync();
      return input;
    } });
  }

  window.RecordSheets = { exercise, feelings, note, customState, weight, stickerMood };
})();
