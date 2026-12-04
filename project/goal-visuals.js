// Visual-first closed-loop graphics for 「好好吃饭」:
// 1. <hh-meal-feedback>: Real-time goal feedback on Record.dc.html (glucose curve + sugar cubes / rainbow plate / kcal gauge)
// 2. <hh-today-pulse>: Always-visible compact goal pulse on Main.dc.html
// 3. <hh-goal-matrix>: 7-day Diet x State dual-track proof on Goal.dc.html
// 4. <hh-meal-clock>: 24h meal-rhythm scatter on Main.dc.html (diet reflects life state)
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  const ic = (name, size = 16) => (window.AppIcons?.svg ? window.AppIcons.svg(name, size) : "");
  const num = (v) => (v !== "" && v != null && Number.isFinite(Number(v)) && Number(v) >= 0) ? Number(v) : null;
  const round1 = (v) => Math.round(v * 10) / 10;

  const vegRe = /青椒|彩椒|卷心菜|白菜|番茄|西红柿|黄瓜|胡萝卜|西兰花|生菜|菠菜|芹菜|茄子|苹果|香蕉|橙子|猕猴桃|橘子|蓝莓|草莓|莓|水果|沙拉|蔬菜|青菜|菌|菇|豆角|秋葵|蔬|牛油果|芦笋|羽衣甘蓝/u;
  const wholeRe = /糙米|杂粮|全麦|燕麦|藜麦|紫米|黑米|荞麦|红薯|紫薯|玉米|豆|鹰嘴豆/u;
  const proteinRe = /蛋|酸奶|牛奶|豆浆|豆腐|鸡胸|鸡肉|鸡腿|牛肉|猪肉|鱼|虾|三文鱼|海鲜|肉|排骨|牛排|蛋白|奶酪|金枪鱼/u;
  const goodFatRe = /三文鱼|牛油果|坚果|核桃|杏仁|橄榄|亚麻籽|鱼|虾|蛋|芝麻/u;

  function foodNamesOf(meal) {
    if (Array.isArray(meal?.foods) && meal.foods.length) {
      return meal.foods.map((f) => String(f?.name ?? "")).filter(Boolean);
    }
    return meal?.name ? [String(meal.name)] : [];
  }

  function hasPlantInMeal(meal) {
    if (foodNamesOf(meal).some((n) => vegRe.test(n))) return true;
    const fiber = Journal.mealFocusNutrient(meal, "fiber");
    return fiber !== null && fiber >= 3;
  }

  function refinedCountOf(meal) {
    if (Array.isArray(meal?.foods) && meal.foods.length) {
      return meal.foods.filter((f) => window.NutritionVisual?.isRefinedCarb(f)).length;
    }
    return meal?.name && window.NutritionVisual?.isRefinedCarb({ name: meal.name }) ? 1 : 0;
  }

  function daySugarTotal(meals) {
    const vals = meals.map((m) => Journal.mealFocusNutrient(m, "addedSugar")).filter((v) => v !== null);
    return vals.length ? round1(vals.reduce((a, b) => a + b, 0)) : null;
  }

  function dayFiberTotal(meals) {
    const vals = meals.map((m) => Journal.mealFocusNutrient(m, "fiber")).filter((v) => v !== null);
    return vals.length ? round1(vals.reduce((a, b) => a + b, 0)) : null;
  }

  // ---- Shared SVG Primitives ----
  function sugarTraySVG(prevGrams, thisGrams, isWarn) {
    const prevCubes = Math.min(5, Math.round((prevGrams || 0) / 5));
    const totalCubes = Math.min(5, Math.round(((prevGrams || 0) + (thisGrams || 0)) / 5));
    const thisCubes = Math.max(0, totalCubes - prevCubes);
    // If this meal adds sugar (>0g) but rounds to 0 cubes while total > 0, highlight 1 cube if under 5
    const showThis = thisGrams > 0 && thisCubes === 0 && prevCubes < 5 ? 1 : thisCubes;
    let html = "";
    for (let i = 0; i < 5; i++) {
      const x = i * 33;
      const isPrev = i < prevCubes;
      const isThis = i >= prevCubes && i < prevCubes + showThis;
      const topFill   = isPrev ? "#EFE7D6" : isThis ? (isWarn ? "#FFD4E0" : "#D6F2E2") : "#FAF8F4";
      const frontFill = isPrev ? "#DFD2BA" : isThis ? (isWarn ? "#F29CB6" : "#7CC9A0") : "#EDE9E2";
      const sideFill  = isPrev ? "#CFC0A3" : isThis ? (isWarn ? "#E37B9B" : "#5DB27E") : "#E2DDD4";
      const stroke    = isPrev ? "#CBBBA0" : isThis ? (isWarn ? "#DE7294" : "#54A877") : "#DDD7CC";
      html += `<g transform="translate(${x + 2}, 4)">
        <path d="M12 1 L23 6 L12 11 L1 6 Z" fill="${topFill}" stroke="${stroke}" stroke-width="1" stroke-linejoin="round"/>
        <path d="M1 6 L12 11 L12 23 L1 18 Z" fill="${frontFill}" stroke="${stroke}" stroke-width="1" stroke-linejoin="round"/>
        <path d="M23 6 L12 11 L12 23 L23 18 Z" fill="${sideFill}" stroke="${stroke}" stroke-width="1" stroke-linejoin="round"/>
        ${isThis ? `<circle cx="12" cy="6" r="1.6" fill="#FFFFFF" opacity=".88"/>` : ""}
      </g>`;
    }
    return `<svg viewBox="0 0 170 30" class="gv-sugar-tray" role="img" aria-label="方糖槽，每颗代表5克添加糖">${html}</svg>`;
  }

  function glucoseCurveSVG(isWarn, uid) {
    if (isWarn) {
      return `<svg viewBox="0 0 326 116" class="gv-curve" role="img" aria-label="餐后血糖趋势示意">
        <defs>
          <linearGradient id="${uid}a" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#F08AA8" stop-opacity="0.28"/>
            <stop offset="55%" stop-color="#F4B63F" stop-opacity="0.10"/>
            <stop offset="100%" stop-color="#F4B63F" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="${uid}l" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#66BC8E"/>
            <stop offset="38%" stop-color="#F08AA8"/>
            <stop offset="72%" stop-color="#8B6EEB"/>
            <stop offset="100%" stop-color="#66BC8E"/>
          </linearGradient>
        </defs>
        <rect x="8" y="54" width="310" height="32" rx="10" fill="#E6F4EC" opacity="0.65"/>
        <line x1="8" y1="54" x2="318" y2="54" stroke="#B6DFC8" stroke-width="1" stroke-dasharray="4 4"/>
        <text x="14" y="67" font-size="10" font-weight="700" fill="#3A9668">平稳区</text>
        <path d="M 14 76 C 68 75, 94 57, 138 58 C 186 59, 232 72, 310 73" fill="none" stroke="#66BC8E" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"/>
        <path d="M 14 76 C 62 75, 90 26, 132 28 C 172 30, 200 86, 246 84 C 276 83, 294 75, 310 75 L 310 93 L 14 93 Z" fill="url(#${uid}a)"/>
        <path d="M 14 76 C 62 75, 90 26, 132 28 C 172 30, 200 86, 246 84 C 276 83, 294 75, 310 75" fill="none" stroke="url(#${uid}l)" stroke-width="3.2" stroke-linecap="round"/>
        <g transform="translate(86, 1)">
          <rect x="0" y="0" width="92" height="20" rx="10" fill="#262421"/>
          <text x="46" y="13.5" text-anchor="middle" font-size="10" font-weight="700" fill="#FAF8F4">升糖偏快</text>
        </g>
        <circle cx="132" cy="28" r="5" fill="#F08AA8" stroke="#FFFFFF" stroke-width="2.4"/>
        <circle cx="242" cy="84" r="4.5" fill="#8B6EEB" stroke="#FFFFFF" stroke-width="2.2"/>
        <text x="242" y="75" text-anchor="middle" font-size="10" font-weight="800" fill="#674AC9">易犯困</text>
        <text x="16" y="110" text-anchor="start" font-size="10" font-weight="600" fill="#9B9389">餐前</text>
        <text x="132" y="110" text-anchor="middle" font-size="10" font-weight="600" fill="#9B9389">+1h</text>
        <text x="242" y="110" text-anchor="middle" font-size="10" font-weight="600" fill="#9B9389">+2.5h</text>
        <text x="310" y="110" text-anchor="end" font-size="10" font-weight="600" fill="#9B9389">+4h</text>
      </svg>`;
    }
    return `<svg viewBox="0 0 326 108" class="gv-curve" role="img" aria-label="平稳血糖曲线">
      <defs>
        <linearGradient id="${uid}a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#66BC8E" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#66BC8E" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="${uid}l" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#66BC8E"/>
          <stop offset="50%" stop-color="#4FA97A"/>
          <stop offset="100%" stop-color="#7A66E0"/>
        </linearGradient>
      </defs>
      <rect x="8" y="40" width="310" height="40" rx="12" fill="#E6F4EC" opacity="0.72"/>
      <text x="14" y="54" font-size="10" font-weight="700" fill="#3A9668">平稳区</text>
      <path d="M 14 68 C 76 67, 108 50, 160 51 C 216 52, 250 65, 310 66 L 310 86 L 14 86 Z" fill="url(#${uid}a)"/>
      <path d="M 14 68 C 76 67, 108 50, 160 51 C 216 52, 250 65, 310 66" fill="none" stroke="url(#${uid}l)" stroke-width="3.2" stroke-linecap="round"/>
      <g transform="translate(106, 14)">
        <rect x="0" y="0" width="108" height="20" rx="10" fill="#262421"/>
        <text x="54" y="13.5" text-anchor="middle" font-size="10" font-weight="700" fill="#FAF8F4">平稳 · 下午清爽</text>
      </g>
      <circle cx="160" cy="51" r="5" fill="#66BC8E" stroke="#FFFFFF" stroke-width="2.4"/>
      <text x="16" y="102" text-anchor="start" font-size="10" font-weight="600" fill="#9B9389">餐前</text>
      <text x="160" y="102" text-anchor="middle" font-size="10" font-weight="600" fill="#9B9389">+1.5h</text>
      <text x="310" y="102" text-anchor="end" font-size="10" font-weight="600" fill="#9B9389">+4h</text>
    </svg>`;
  }

  // ---- 1. Real-time Meal Feedback Data (Record.dc.html) ----
  function mealFeedback({ date, focusId, meal, existingMeals = [] }) {
    const names = foodNamesOf(meal);
    const hasNameOrFood = names.length > 0;
    const kcal = num(meal?.kcal);
    const carb = num(meal?.carb);
    const pro = num(meal?.pro);
    const fat = num(meal?.fat);
    const addedSugar = num(meal?.addedSugar);
    const totalSugar = num(meal?.totalSugar);
    const fiber = num(meal?.fiber);
    const hasNutrition = [kcal, carb, pro, fat, addedSugar, totalSugar, fiber].some((v) => v !== null);
    if (!hasNameOrFood && !hasNutrition) return null;

    const refined = refinedCountOf(meal);
    const allText = names.join(" ");
    const minutes = Number.isInteger(meal?.at) ? meal.at : 720;

    if (focusId === "sugar") {
      const prevSugar = daySugarTotal(existingMeals) ?? 0;
      const thisSugar = addedSugar ?? 0;
      const afterSugar = round1(prevSugar + thisSugar);
      const highSugar = (addedSugar !== null && addedSugar >= 6) || (totalSugar !== null && totalSugar >= 18) || afterSugar > 25;
      const isWarn = highSugar || (refined > 0 && (pro === null || pro < 22));
      const pills = [];
      if (refined > 0) pills.push({ ic: "fiber", text: "先吃菜肉再吃主食", tone: "mint" });
      if (isWarn) pills.push({ ic: "walk", text: "饭后走 15 分", tone: "amber" });
      if (!isWarn) {
        if (addedSugar === 0 || (addedSugar === null && !highSugar)) pills.push({ ic: "light", text: addedSugar === 0 ? "0 添加糖" : "低糖稳稳的", tone: "mint" });
        if ((pro !== null && pro >= 18) || proteinRe.test(allText)) pills.push({ ic: "protein", text: "蛋白充足", tone: "violet" });
        if (pills.length < 2 && vegRe.test(allText)) pills.push({ ic: "fiber", text: "有蔬果打底", tone: "mint" });
      }
      const echo = isWarn
        ? (addedSugar !== null ? `已记下这餐 · 今日方糖 ${afterSugar}/25g，饭后走 15 分更稳` : "已记下这餐 · 精制主食偏多，饭后走 15 分下午更清爽")
        : (addedSugar !== null ? `这顿很稳 · 今日添加糖 ${afterSugar}/25g，下午大概率很清爽` : "这顿吃得很稳，血糖波动小，下午更清爽");
      return {
        mode: "sugar", isWarn, stampIcon: "sugar",
        stampText: isWarn ? "抗糖饮食 · 留意波动" : "抗糖饮食 · 吃得很稳",
        rightMeta: kcal !== null ? `整餐 ${Math.round(kcal)} kcal` : "",
        prevSugar, thisSugar, afterSugar, sugarKnown: addedSugar !== null || prevSugar > 0,
        pills: pills.slice(0, 2), echo
      };
    }

    if (focusId === "antiInflammatory") {
      const prevFiber = dayFiberTotal(existingMeals) ?? 0;
      const thisFiber = fiber ?? 0;
      const afterFiber = round1(prevFiber + thisFiber);
      const segs = [
        { label: "蔬果", ic: "fiber", color: "#66BC8E", on: vegRe.test(allText) || (fiber !== null && fiber >= 3) },
        { label: "全谷", ic: "grain", color: "#EBB044", on: wholeRe.test(allText) },
        { label: "蛋白", ic: "protein", color: "#8B6EEB", on: proteinRe.test(allText) || (pro !== null && pro >= 15) },
        { label: "好脂", ic: "fat", color: "#649BD8", on: goodFatRe.test(allText) }
      ];
      const count = segs.filter((s) => s.on).length;
      const isWarn = count <= 1 && (fiber === null || fiber < 4);
      const pills = [];
      if (fiber !== null && fiber >= 5) pills.push({ ic: "fiber", text: `膳食纤维 +${round1(fiber)}g`, tone: "mint" });
      else if (!segs[0].on) pills.push({ ic: "fiber", text: "下顿补一份深色蔬果", tone: "mint" });
      if (segs[3].on) pills.push({ ic: "fat", text: "好脂肪充足", tone: "violet" });
      else if (pills.length < 2) pills.push({ ic: "light", text: count >= 3 ? "抗炎搭配很全" : "多喝温水缓一缓", tone: count >= 3 ? "mint" : "violet" });
      const echo = count >= 2 || (fiber !== null && fiber >= 5)
        ? `很滋养的一顿 · 今日膳食纤维 ${afterFiber}/25g`
        : "已记下这餐 · 晚饭顺手加份深色青菜吧";
      return {
        mode: "antiInflammatory", isWarn, stampIcon: "fiber",
        stampText: count >= 3 ? "抗炎饮食 · 搭配很全" : count >= 2 ? "抗炎饮食 · 滋养不错" : "抗炎饮食 · 下顿补蔬果",
        rightMeta: fiber !== null ? `纤维 +${round1(fiber)}g` : (kcal !== null ? `${Math.round(kcal)} kcal` : ""),
        segs, count, afterFiber, pills: pills.slice(0, 2), echo
      };
    }

    // Basic / Balanced focus
    const prevKcal = existingMeals.reduce((sum, m) => sum + (Number.isFinite(m.kcal) ? m.kcal : 0), 0);
    const thisKcal = kcal ?? 0;
    const afterKcal = Math.round(prevKcal + thisKcal);
    const target = Journal.readGoal().kcal || 1800;
    const pct = Math.round((afterKcal / target) * 100);
    const late = minutes >= 21 * 60 + 30;
    const isWarn = late || pct > 105;
    const macroEnergy = [(carb ?? 0) * 4, (pro ?? 0) * 4, (fat ?? 0) * 9];
    const macroTotal = macroEnergy.reduce((a, b) => a + b, 0);
    const ratios = macroTotal > 0 ? macroEnergy.map((v) => Math.round((v / macroTotal) * 100)) : [45, 25, 30];
    const left = target - afterKcal;
    const pills = [];
    if (late) pills.push({ ic: "dinner", text: `${Journal.clock(minutes)} 偏晚`, tone: "violet" });
    if (pro !== null && pro >= 20) pills.push({ ic: "protein", text: `高蛋白 ${Math.round(pro)}g`, tone: "violet" });
    if (left >= 0 && !late) pills.push({ ic: "light", text: `今日余 ${left} kcal`, tone: "mint" });
    else if (late) pills.push({ ic: "bed", text: "慢吃别立刻躺", tone: "amber" });
    else if (left < 0) pills.push({ ic: "walk", text: "饭后轻松走走", tone: "amber" });
    const echo = late
      ? "辛苦了，热乎吃完早点休息"
      : left >= 0
      ? `已记下这餐 · 今日进度 ${pct}%，节奏很稳`
      : "已记下这餐 · 略超一点没关系，明天自然调回来";
    return {
      mode: "basic", isWarn, stampIcon: "light",
      stampText: late ? "均衡轻盈 · 偏晚进食" : pct > 105 ? "均衡轻盈 · 略超参考" : "均衡轻盈 · 节奏刚好",
      rightMeta: kcal !== null ? `整餐 ${Math.round(kcal)} kcal` : "",
      pct, target, left, late, ratios,
      headline: late ? `${Journal.clock(minutes)} 偏晚进食` : left >= 0 ? `今日余 ${left} kcal` : `超出 ${-left} kcal`,
      subLeft: macroTotal > 0 ? `蛋白占比 ${ratios[1]}%` : "营养待补充",
      subRight: late ? "慢吃早睡" : (ratios[1] >= 22 ? "饱腹感稳" : "下顿加点蛋白"),
      pills: pills.slice(0, 2), echo
    };
  }

  // ---- 2. Today Pulse Data (Main.dc.html) ----
  function todayPulse(date) {
    const meals = Journal.readMeals(date);
    if (!meals.length) return null;
    const focus = Journal.readDietFocus();
    const movedAfterMeal = Journal.exercisesOn(date).some((e) => e.afterMeal);
    const hasLunchOrDinner = meals.some((m) => ["lunch", "dinner"].includes(Journal.kindKeyOf(m)));

    if (focus.id === "sugar") {
      const sugar = daySugarTotal(meals);
      const refined = meals.reduce((sum, m) => sum + refinedCountOf(m), 0);
      const isWarn = (sugar !== null && sugar > 20) || refined > 0;
      const tip = (sugar !== null && sugar > 25)
        ? "今天糖偏多，晚饭清淡点"
        : refined > 0 ? "晚饭多留蔬菜和蛋白" : "今天控糖很稳";
      return {
        mode: "sugar", date, sugar: sugar ?? 0, sugarKnown: sugar !== null,
        refined, isWarn, tip,
        showWalkBtn: date === Journal.today && hasLunchOrDinner && !movedAfterMeal
      };
    }

    if (focus.id === "antiInflammatory") {
      const fiber = dayFiberTotal(meals);
      const vegMeals = meals.filter(hasPlantInMeal).length;
      const leaves = fiber !== null ? Math.min(5, Math.round(fiber / 5)) : Math.min(5, vegMeals * 2);
      const left = fiber !== null ? Math.max(0, round1(25 - fiber)) : null;
      const tip = left === 0 ? "今天膳食纤维达标了" : left !== null ? `离 25g 目标差 ${left}g` : vegMeals >= 2 ? "今天蔬果覆盖很棒" : "下顿补份深色蔬果";
      return {
        mode: "antiInflammatory", date, fiber, leaves, vegMeals, tip
      };
    }

    // Basic / Balanced
    const entry = Journal.day(date);
    const target = Journal.readGoal().kcal;
    const pct = target ? Math.round((entry.kcal / target) * 100) : null;
    const byKind = {};
    for (const m of meals) {
      const k = Journal.kindKeyOf(m);
      if (k && !byKind[k]) byKind[k] = Journal.clock(Journal.mealMinutes(m));
    }
    const pro = entry.macroKnown[1] ? entry.grams[1] : null;
    return {
      mode: "basic", date, kcal: entry.kcal, target, pct, pro,
      slots: [
        { label: "早", time: byKind.breakfast || "" },
        { label: "午", time: byKind.lunch || "" },
        { label: "晚", time: byKind.dinner || "" }
      ]
    };
  }

  // ---- 3. Goal Page Dual-Track Proof (Goal.dc.html) ----
  function dayGoalStatus(date, focusId) {
    const meals = Journal.readMeals(date);
    if (!meals.length) return "none";
    if (focusId === "sugar") {
      const sugar = daySugarTotal(meals);
      const refined = meals.reduce((sum, m) => sum + refinedCountOf(m), 0);
      if (sugar !== null) return sugar <= 25 ? "ok" : "warn";
      return refined <= 1 ? "ok" : "warn";
    }
    if (focusId === "antiInflammatory") {
      const fiber = dayFiberTotal(meals);
      const vegMeals = meals.filter(hasPlantInMeal).length;
      if (fiber !== null) return fiber >= 18 ? "ok" : "warn";
      return vegMeals >= 2 ? "ok" : "warn";
    }
    // basic / balanced
    const lastMin = Math.max(...meals.map(Journal.mealMinutes));
    const target = Journal.readGoal().kcal;
    const kcal = Journal.day(date).kcal;
    const overKcal = target && kcal > target * 1.15;
    return (!overKcal && lastMin < 21 * 60 + 30) ? "ok" : "warn";
  }

  function weekGoalProof(weekStart) {
    const focus = Journal.readDietFocus();
    const today = Journal.today;
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = Journal.addDays(weekStart, i);
      const future = date > today;
      const diet = future ? "none" : dayGoalStatus(date, focus.id);
      const stateMeta = future ? null : Journal.dayStateMeta(date);
      return {
        date, wd: Journal.dayName(date).slice(1), future,
        diet, state: stateMeta?.tone ?? "", stateIcon: stateMeta?.icon ?? ""
      };
    });

    const okDays = days.filter((d) => d.diet === "ok");
    const warnDays = days.filter((d) => d.diet === "warn");
    const okWithState = okDays.filter((d) => d.state);
    const warnWithState = warnDays.filter((d) => d.state);
    const okGood = okWithState.filter((d) => ["light", "spirit"].includes(d.state)).length;
    const warnLow = warnWithState.filter((d) => ["sleepy", "puffy"].includes(d.state)).length;

    return {
      focusId: focus.id,
      focusShort: focus.id === "sugar" ? "抗糖" : focus.id === "antiInflammatory" ? "抗炎" : "轻盈",
      warnIcon: focus.id === "sugar" ? "addedSugar" : focus.id === "antiInflammatory" ? "grain" : "dinner",
      days,
      okCount: okDays.length,
      warnCount: warnDays.length,
      okWithState: okWithState.length,
      okGood,
      okGoodPct: okWithState.length ? Math.round((okGood / okWithState.length) * 100) : null,
      warnWithState: warnWithState.length,
      warnLow,
      warnLowPct: warnWithState.length ? Math.round((warnLow / warnWithState.length) * 100) : null
    };
  }

  // ---- 4. Meal-Clock Scatter (Main.dc.html: Diet reflects Life State) ----
  function mealClock(weekStart) {
    const today = Journal.today;
    const rows = [];
    let lateNights = 0;
    let skippedBreakfast = 0;
    let loggedDays = 0;

    for (let i = 0; i < 7; i++) {
      const date = Journal.addDays(weekStart, i);
      if (date > today) break;
      const meals = Journal.readMeals(date);
      if (!meals.length) continue;
      loggedDays++;
      const hasBreakfast = meals.some((m) => Journal.kindKeyOf(m) === "breakfast" || Journal.mealMinutes(m) < 630);
      if (!hasBreakfast && (date < today || Journal.nowMinutes() > 690)) skippedBreakfast++;
      const pts = meals.map((m) => {
        const min = Journal.mealMinutes(m);
        const late = min >= 21 * 60;
        return { min, late };
      });
      if (pts.some((p) => p.late)) lateNights++;
      rows.push({ wd: Journal.dayName(date).slice(1), pts, missedBreakfast: !hasBreakfast && (date < today || Journal.nowMinutes() > 690) });
    }
    if (loggedDays < 2) return null;

    const badge = lateNights > 0 ? `${lateNights} 晚偏晚` : skippedBreakfast > 0 ? `${skippedBreakfast} 天漏早饭` : "作息很稳";
    const note = lateNights >= 2
      ? "最近有点忙，记得按时喂饱自己"
      : skippedBreakfast >= 2
      ? "早上赶时间吗？带颗蛋或牛奶也好"
      : lateNights === 1
      ? "偶有一晚吃得晚，明天早点睡回来"
      : "三餐节奏规律，这周在好好照顾自己";
    return { rows, lateNights, skippedBreakfast, badge, note };
  }

  // ---- 5. Habit 7-day Dot Matrix (Goal.dc.html) ----
  function habitDots(id, weekDays) {
    const today = Journal.today;
    return weekDays.map((date) => {
      if (date > today) return "future";
      const meals = Journal.readMeals(date);
      if (id === "lowSugarDay") {
        if (!meals.length) return "off";
        const s = daySugarTotal(meals);
        return (s !== null ? s <= 25 : meals.reduce((a, m) => a + refinedCountOf(m), 0) <= 1) ? "on" : "off";
      }
      if (id === "vegTwoMeals") {
        if (!meals.length) return "off";
        return meals.filter(hasPlantInMeal).length >= 2 ? "on" : "off";
      }
      if (id === "earlyLastBite") {
        if (!meals.length) return "off";
        return Math.max(...meals.map(Journal.mealMinutes)) < 1380 ? "on" : "off";
      }
      if (id === "strengthTwice") {
        return Journal.movementSummary(date).strengthCount > 0 ? "on" : "off";
      }
      if (id === "walkAfterDinner") {
        return Journal.exercisesOn(date).some((e) => e.afterMeal && e.at >= 1020) ? "on" : "off";
      }
      return "off";
    });
  }

  // ---- 6. Custom Elements ----
  if (typeof customElements !== "undefined" && !customElements.get("hh-meal-feedback")) {
    class HhMealFeedback extends HTMLElement {
      static get observedAttributes() { return ["data-payload"]; }
      connectedCallback() { this.render(); }
      attributeChangedCallback() { if (this.isConnected) this.render(); }
      render() {
        const raw = this.getAttribute("data-payload");
        if (!raw) { this.innerHTML = ""; return; }
        let d;
        try { d = JSON.parse(raw); } catch { this.innerHTML = ""; return; }
        if (!d) { this.innerHTML = ""; return; }
        const uid = "mf" + Math.random().toString(36).slice(2, 6);
        let body = "";
        if (d.mode === "sugar") {
          body = `${glucoseCurveSVG(d.isWarn, uid)}
            <div class="gv-divider gv-tray-row">
              <div>
                <span class="gv-micro-label">今日方糖槽（每颗 5g）</span>
                ${sugarTraySVG(d.prevSugar, d.thisSugar, d.isWarn)}
              </div>
              <div class="gv-tray-stat">
                <strong>${esc(d.afterSugar)}<small> / 25g</small></strong>
                <span data-tone="${d.isWarn ? "rose" : "mint"}">${d.sugarKnown ? `这顿 +${esc(d.thisSugar)}g` : "可补充添加糖"}</span>
              </div>
            </div>`;
        } else if (d.mode === "antiInflammatory") {
          const segs = d.segs;
          const colors = segs.map((s) => s.on ? s.color : "#E9E4DC");
          body = `<div class="gv-plate-row">
            <svg viewBox="0 0 92 92" class="gv-plate-ring" role="img" aria-label="抗炎拼图 ${d.count}/4">
              <circle cx="46" cy="46" r="34" fill="none" stroke="${colors[0]}" stroke-width="9" stroke-dasharray="46 168" stroke-dashoffset="0" stroke-linecap="round" transform="rotate(-90 46 46)"/>
              <circle cx="46" cy="46" r="34" fill="none" stroke="${colors[1]}" stroke-width="9" stroke-dasharray="46 168" stroke-dashoffset="-53" stroke-linecap="round" transform="rotate(-90 46 46)"/>
              <circle cx="46" cy="46" r="34" fill="none" stroke="${colors[2]}" stroke-width="9" stroke-dasharray="46 168" stroke-dashoffset="-106" stroke-linecap="round" transform="rotate(-90 46 46)"/>
              <circle cx="46" cy="46" r="34" fill="none" stroke="${colors[3]}" stroke-width="9" stroke-dasharray="46 168" stroke-dashoffset="-159" stroke-linecap="round" transform="rotate(-90 46 46)"/>
              <text x="46" y="45" text-anchor="middle" font-size="18" font-weight="800" fill="#262421">${d.count}<tspan font-size="12" fill="#8C847A">/4</tspan></text>
              <text x="46" y="59" text-anchor="middle" font-size="10" font-weight="700" fill="#8C847A">抗炎拼图</text>
            </svg>
            <div class="gv-plate-grid">
              ${segs.map((s) => `<span class="gv-plate-pill" data-on="${s.on}">${ic(s.ic, 15)}<span>${esc(s.label)}</span></span>`).join("")}
            </div>
          </div>`;
        } else {
          const arc = Math.min(1, d.pct / 100) * 141.4;
          const stroke = d.isWarn ? "#E89268" : "#66BC8E";
          body = `<div class="gv-gauge-row">
            <svg viewBox="0 0 116 68" class="gv-gauge" role="img" aria-label="今日热量进度 ${d.pct}%">
              <path d="M 13 58 A 45 45 0 0 1 103 58" fill="none" stroke="#ECE8E1" stroke-width="10" stroke-linecap="round"/>
              <path d="M 13 58 A 45 45 0 0 1 103 58" fill="none" stroke="${stroke}" stroke-width="10" stroke-dasharray="${arc.toFixed(1)} 141.4" stroke-linecap="round"/>
              <text x="58" y="47" text-anchor="middle" font-size="17" font-weight="800" fill="#262421">${d.pct}%</text>
              <text x="58" y="62" text-anchor="middle" font-size="10" font-weight="700" fill="#8C847A">/${d.target} kcal</text>
            </svg>
            <div class="gv-gauge-side">
              <strong>${esc(d.headline)}</strong>
              <div class="gv-ribbon">
                <i style="width:${Math.max(8, d.ratios[0])}%;background:linear-gradient(90deg,#F0BF60,#E8AC46)"></i>
                <i style="width:${Math.max(8, d.ratios[1])}%;background:linear-gradient(90deg,#8B6EEB,#7252E2)"></i>
                <i style="width:${Math.max(8, d.ratios[2])}%;background:linear-gradient(90deg,#80CCA3,#66BC8E)"></i>
              </div>
              <div class="gv-gauge-sub"><span>${esc(d.subLeft)}</span><span>${esc(d.subRight)}</span></div>
            </div>
          </div>`;
        }

        const pillsHtml = (d.pills || []).map((p) =>
          `<span class="gv-pill" data-tone="${esc(p.tone)}">${ic(p.ic, 14)}<span>${esc(p.text)}</span></span>`
        ).join("");

        this.innerHTML = `<section class="gv-feedback-card" data-mode="${esc(d.mode)}" data-warn="${d.isWarn}" aria-label="目标实时反馈">
          <div class="gv-feedback-head">
            <span class="gv-stamp">${ic(d.stampIcon, 13)}<span>${esc(d.stampText)}</span></span>
            ${d.rightMeta ? `<span class="gv-meta">${esc(d.rightMeta)}</span>` : ""}
          </div>
          ${body}
          ${pillsHtml ? `<div class="gv-pills">${pillsHtml}</div>` : ""}
        </section>`;
      }
    }
    customElements.define("hh-meal-feedback", HhMealFeedback);
  }

  if (typeof customElements !== "undefined" && !customElements.get("hh-today-pulse")) {
    class HhTodayPulse extends HTMLElement {
      static get observedAttributes() { return ["data-payload"]; }
      connectedCallback() { this.render(); }
      attributeChangedCallback() { if (this.isConnected) this.render(); }
      render() {
        const raw = this.getAttribute("data-payload");
        if (!raw) { this.innerHTML = ""; return; }
        let d;
        try { d = JSON.parse(raw); } catch { this.innerHTML = ""; return; }
        if (!d) { this.innerHTML = ""; return; }

        if (d.mode === "sugar") {
          const pct = d.sugarKnown ? Math.min(96, Math.max(4, Math.round((d.sugar / 25) * 100))) : 6;
          this.innerHTML = `<div class="gv-pulse" data-mode="sugar">
            <div class="gv-pulse-top">
              <div>
                <div class="gv-pulse-title">${ic("sugar", 16)}<span>今日控糖</span></div>
                <div class="gv-pulse-tray">${sugarTraySVG(0, d.sugar, d.isWarn)}</div>
              </div>
              <div class="gv-pulse-stat">
                <strong>${d.sugarKnown ? esc(d.sugar) : "—"}<small>/25g</small></strong>
                <span class="gv-mini-pill" data-tone="${d.refined > 0 ? "amber" : "mint"}">${ic("grain", 12)}<span>${d.refined > 0 ? `精制 ${d.refined} 份` : "0 精制"}</span></span>
              </div>
            </div>
            <div class="gv-grad-track" role="presentation"><span class="gv-grad-thumb" style="left:${pct}%"></span></div>
            <div class="gv-divider gv-pulse-foot">
              <span class="gv-pulse-tip">${ic(d.isWarn ? "fiber" : "light", 14)}<span>${esc(d.tip)}</span></span>
              ${d.showWalkBtn
                ? `<button type="button" class="gv-pulse-action" data-action="walk">${ic("walk", 13)}<span>走了 15 分</span></button>`
                : `<a class="gv-pulse-action" href="${esc(Journal.link("Goal", d.date))}">目标对照 ${ic("right", 12)}</a>`}
            </div>
          </div>`;
        } else if (d.mode === "antiInflammatory") {
          const leavesHtml = Array.from({ length: 5 }, (_, i) =>
            `<span class="gv-leaf" data-on="${i < d.leaves}">${ic("fiber", 20)}</span>`
          ).join("");
          const pct = d.fiber !== null ? Math.min(96, Math.max(6, Math.round((d.fiber / 25) * 100))) : Math.min(90, Math.max(8, d.vegMeals * 35));
          this.innerHTML = `<div class="gv-pulse" data-mode="antiInflammatory">
            <div class="gv-pulse-top">
              <div>
                <div class="gv-pulse-title">${ic("fiber", 16)}<span>今日抗炎纤维</span></div>
                <div class="gv-leaves">${leavesHtml}</div>
              </div>
              <div class="gv-pulse-stat">
                <strong>${d.fiber !== null ? esc(d.fiber) : "—"}<small>/25g</small></strong>
                <span class="gv-mini-pill" data-tone="mint">蔬果 ${d.vegMeals} 餐</span>
              </div>
            </div>
            <div class="gv-grad-track" data-tone="fiber" role="presentation"><span class="gv-grad-thumb" style="left:${pct}%"></span></div>
            <div class="gv-divider gv-pulse-foot">
              <span class="gv-pulse-tip">${ic("fiber", 14)}<span>${esc(d.tip)}</span></span>
              <a class="gv-pulse-action" href="${esc(Journal.link("Goal", d.date))}">目标对照 ${ic("right", 12)}</a>
            </div>
          </div>`;
        } else {
          const slotsHtml = d.slots.map((s) =>
            s.time
              ? `<span class="gv-slot" data-on="true">${esc(s.label)} ${esc(s.time)}</span>`
              : `<span class="gv-slot" data-on="false">${esc(s.label)}</span>`
          ).join('<span class="gv-slot-dash">—</span>');
          const ringHtml = d.pct !== null
            ? `<svg viewBox="0 0 46 46" class="gv-mini-ring" role="img" aria-label="热量进度 ${d.pct}%">
                <circle cx="23" cy="23" r="18" fill="none" stroke="#ECE8E1" stroke-width="5"/>
                <circle cx="23" cy="23" r="18" fill="none" stroke="${d.pct > 105 ? "#E89268" : "#7A66E0"}" stroke-width="5" stroke-dasharray="${Math.min(113, Math.round(d.pct / 100 * 113))} 113" stroke-linecap="round" transform="rotate(-90 23 23)"/>
                <text x="23" y="27" text-anchor="middle" font-size="11" font-weight="800" fill="#262421">${d.pct}%</text>
              </svg>`
            : `<div class="gv-pulse-stat"><strong>${d.pro !== null ? esc(d.pro) + "g" : esc(d.kcal)}</strong><span class="gv-mini-pill" data-tone="violet">${d.pro !== null ? "今日蛋白" : "kcal"}</span></div>`;
          this.innerHTML = `<div class="gv-pulse" data-mode="basic">
            <div class="gv-pulse-top">
              <div class="gv-pulse-rhythm">
                <div class="gv-pulse-title">${ic("light", 16)}<span>今日三餐节奏</span></div>
                <div class="gv-slots">${slotsHtml}</div>
              </div>
              ${ringHtml}
            </div>
          </div>`;
        }

        const walkBtn = this.querySelector('[data-action="walk"]');
        if (walkBtn) {
          walkBtn.addEventListener("click", () => {
            this.dispatchEvent(new CustomEvent("quickwalk", { bubbles: true, detail: { date: d.date } }));
          });
        }
      }
    }
    customElements.define("hh-today-pulse", HhTodayPulse);
  }

  if (typeof customElements !== "undefined" && !customElements.get("hh-goal-matrix")) {
    class HhGoalMatrix extends HTMLElement {
      static get observedAttributes() { return ["data-payload"]; }
      connectedCallback() { this.render(); }
      attributeChangedCallback() { if (this.isConnected) this.render(); }
      render() {
        const raw = this.getAttribute("data-payload");
        if (!raw) { this.innerHTML = ""; return; }
        let d;
        try { d = JSON.parse(raw); } catch { this.innerHTML = ""; return; }
        if (!d) { this.innerHTML = ""; return; }

        const stateBg = { light: "#E6F4EC", spirit: "#FFF3D9", sleepy: "#EEEAFC", puffy: "#E6EFF9", ok: "#F2F0EC", "": "#F3F2EF" };
        const cols = d.days.map((day) => {
          const topBg = day.diet === "ok" ? "#E4F5EC" : day.diet === "warn" ? "#FCEBF0" : "#EFECE6";
          const lineCol = day.diet === "ok" ? "#9CD6B5" : day.diet === "warn" ? "#F0A8BE" : "#E5DFD6";
          const topInner = day.diet === "ok"
            ? `<span class="gv-check-ok">${ic("check", 15)}</span>`
            : day.diet === "warn"
            ? ic(d.warnIcon, 16)
            : "";
          const botInner = day.stateIcon ? ic(day.stateIcon, 17) : "";
          return `<a class="gv-mx-col" href="${esc(Journal.link("Day", day.date))}" aria-label="${esc(day.wd)}">
            <span class="gv-mx-dot" style="background:${topBg}">${topInner}</span>
            <i class="gv-mx-line" style="background:${lineCol}"></i>
            <span class="gv-mx-dot" style="background:${stateBg[day.state] || "#F3F2EF"}">${botInner}</span>
            <small>${esc(day.wd)}</small>
          </a>`;
        }).join("");

        let donuts = "";
        if (d.okWithState > 0 || d.warnWithState > 0) {
          const okDash = d.okGoodPct !== null ? Math.round((d.okGoodPct / 100) * 104) : 0;
          const warnDash = d.warnLowPct !== null ? Math.round((d.warnLowPct / 100) * 104) : 0;
          donuts = `<div class="gv-donuts">
            <div class="gv-donut-tile" data-tone="mint">
              <svg viewBox="0 0 44 44" class="gv-donut-svg">
                <circle cx="22" cy="22" r="16.5" fill="none" stroke="#CBE9D7" stroke-width="5"/>
                <circle cx="22" cy="22" r="16.5" fill="none" stroke="#4FA97A" stroke-width="5" stroke-dasharray="${okDash} 104" stroke-linecap="round" transform="rotate(-90 22 22)"/>
                <text x="22" y="26" text-anchor="middle" font-size="11" font-weight="800" fill="#2D7D54">${d.okGoodPct !== null ? d.okGoodPct + "%" : "—"}</text>
              </svg>
              <div>
                <strong>达标 ${d.okCount} 天</strong>
                <span>${ic("light", 13)}轻盈精神 ${d.okGood}/${d.okWithState}</span>
              </div>
            </div>
            <div class="gv-donut-tile" data-tone="violet">
              <svg viewBox="0 0 44 44" class="gv-donut-svg">
                <circle cx="22" cy="22" r="16.5" fill="none" stroke="#DDD5F6" stroke-width="5"/>
                <circle cx="22" cy="22" r="16.5" fill="none" stroke="#8B6EEB" stroke-width="5" stroke-dasharray="${warnDash} 104" stroke-linecap="round" transform="rotate(-90 22 22)"/>
                <text x="22" y="26" text-anchor="middle" font-size="11" font-weight="800" fill="#5C40C6">${d.warnWithState ? d.warnLow + "/" + d.warnWithState : "—"}</text>
              </svg>
              <div>
                <strong>偏高 ${d.warnCount} 天</strong>
                <span>${ic("sleepy", 13)}犯困浮肿</span>
              </div>
            </div>
          </div>`;
        } else {
          donuts = `<p class="gv-mx-hint">记下饭菜并顺手点一下当天感觉，这里会自动对照出身体回响。</p>`;
        }

        this.innerHTML = `<div class="gv-matrix-box">
          <div class="gv-mx-head"><span>上 · ${esc(d.focusShort)}达标</span><span>下 · 当天状态</span></div>
          <div class="gv-mx-grid">${cols}</div>
        </div>${donuts}`;
      }
    }
    customElements.define("hh-goal-matrix", HhGoalMatrix);
  }

  if (typeof customElements !== "undefined" && !customElements.get("hh-meal-clock")) {
    class HhMealClock extends HTMLElement {
      static get observedAttributes() { return ["data-payload"]; }
      connectedCallback() { this.render(); }
      attributeChangedCallback() { if (this.isConnected) this.render(); }
      render() {
        const raw = this.getAttribute("data-payload");
        if (!raw) { this.innerHTML = ""; return; }
        let d;
        try { d = JSON.parse(raw); } catch { this.innerHTML = ""; return; }
        if (!d || !d.rows?.length) { this.innerHTML = ""; return; }

        const rowH = 16;
        const topPad = 16;
        const chartH = topPad + d.rows.length * rowH + 6;
        const svgH = chartH + 20;
        // Map 06:00 (360) -> x=28, 23:00 (1380) -> x=292
        const xOf = (min) => {
          const clamped = Math.max(360, Math.min(1410, min));
          return Math.round((28 + ((clamped - 360) / (1410 - 360)) * 264) * 10) / 10;
        };
        const lateX = xOf(21 * 60);

        const rowsSvg = d.rows.map((r, idx) => {
          const y = topPad + idx * rowH + 4;
          const missDot = r.missedBreakfast
            ? `<circle cx="${xOf(480)}" cy="${y}" r="4.6" fill="#FFFDF8" stroke="#CBBFA9" stroke-width="1.6" stroke-dasharray="2.5 2"/>`
            : "";
          const pts = r.pts.map((p) => {
            const fill = p.late ? "#F08AA8" : p.min >= 1200 ? "#EBB044" : "#66BC8E";
            return `<circle cx="${xOf(p.min)}" cy="${y}" r="5" fill="${fill}" stroke="#FFFDF8" stroke-width="1.6"/>`;
          }).join("");
          return `<text x="6" y="${y + 3.5}" font-size="10.5" font-weight="700" fill="#8C847A">${esc(r.wd)}</text>
            <line x1="24" y1="${y}" x2="296" y2="${y}" stroke="#EFEAE2" stroke-width="1.2"/>
            ${missDot}${pts}`;
        }).join("");

        this.innerHTML = `<div class="gv-clock-card">
          <span class="gv-clock-tape" aria-hidden="true"></span>
          <div class="gv-clock-head">
            <span class="gv-clock-title">${ic("dinner", 16)}<strong>三餐作息 · 映照生活</strong></span>
            <span class="gv-mini-pill" data-tone="${d.lateNights > 0 || d.skippedBreakfast > 0 ? "amber" : "mint"}">${esc(d.badge)}</span>
          </div>
          <svg viewBox="0 0 306 ${svgH}" class="gv-clock-svg" role="img" aria-label="本周三餐作息分布图">
            <rect x="${lateX}" y="4" width="${Math.max(36, 300 - lateX)}" height="${chartH - 4}" rx="10" fill="#FDF1DA" opacity="0.72"/>
            <line x1="${lateX}" y1="4" x2="${lateX}" y2="${chartH}" stroke="#E6B768" stroke-width="1.2" stroke-dasharray="3 3"/>
            <text x="${Math.min(280, lateX + (300 - lateX) / 2)}" y="14" text-anchor="middle" font-size="9.5" font-weight="800" fill="#A66E17">21:00+</text>
            ${rowsSvg}
            <text x="${xOf(480)}" y="${svgH - 4}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#9B9389">08:00</text>
            <text x="${xOf(750)}" y="${svgH - 4}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#9B9389">12:30</text>
            <text x="${xOf(1140)}" y="${svgH - 4}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#9B9389">19:00</text>
            <text x="${xOf(1320)}" y="${svgH - 4}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#A66E17">22:00</text>
          </svg>
          <div class="gv-clock-foot">
            <span>${esc(d.note)}</span>
            ${d.skippedBreakfast > 0 ? `<small>○ 漏早饭</small>` : ""}
          </div>
        </div>`;
      }
    }
    customElements.define("hh-meal-clock", HhMealClock);
  }

  window.GoalVisuals = { mealFeedback, todayPulse, weekGoalProof, mealClock, habitDots, hasPlantInMeal };
})();
