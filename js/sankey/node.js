// Node object constructor
//node name
//node position (X,Y)
//whether node is vertical (true) or horizontal (false)
//new node object
var labelboxNameSpace = {
	titleOnly: true,
	valueOnly: true,
};
var sankeyNode = function (code, positionNormalized, vertical, reverse, position) {
	this.code = code;
	this.name = languageNameSpace.labels[code];
	this.positionNormalized = positionNormalized.clone();
	this.position = new Vec2(xScale(positionNormalized.x), yScale(positionNormalized.y));
	this.vertical = (typeof vertical === 'undefined') ? true : vertical;
	this.reverse = (typeof reverse === 'undefined') ? false : reverse;
	this.flowIn = new Flow(code + "_inflow");
	this.flowOut = new Flow(code + "_outflow");
	this.nodeIn = [];
	this.nodeOut = [];
	this.thickness = xScale(dataNameSpace.nodeThickness);
	this.draw = true;
	this.labelPosition = (typeof position !== "undefined") ? position : "T";
};

// return current position to attach a new in-/out-flow
sankeyNode.prototype.positionIO = function (isInflow) {
	var size = (isInflow) ? this.flowIn.size() : this.flowOut.size();
	var thickness = (0.5 - isInflow) * this.thickness;
	var shift = new Vec2(thickness, (1. - 2. * this.reverse) * size);
	if (!this.vertical) {
		shift.set(shift.y, shift.x);
	}
	return this.position.Plus(shift);
};

sankeyNode.prototype.positionIn = function () {
	return this.positionIO(true);
};
sankeyNode.prototype.positionOut = function () {
	return this.positionIO(false);
};

// loss function: in-/out-flow balance at the node
sankeyNode.prototype.loss = function () {
	return (this.flowIn.value - this.flowOut.value);
};

sankeyNode.prototype.value = function () {
	return Math.max(this.flowIn.value, this.flowOut.value)
};

// flags of the side (in or out) that gives the node its value
sankeyNode.prototype.flags = function () {
	const side = this.flowIn.value >= this.flowOut.value ? this.flowIn : this.flowOut;
	return unionFlags(...side.flags);
};

sankeyNode.prototype.size = function () {
	return Math.max(this.flowIn.size(), this.flowOut.size())
};

sankeyNode.prototype.checkEnergyConservation = function (thresh) {
	if (typeof thresh === "undefined") thresh = dataNameSpace.energyWarningThreshold;
	if (!this.nodeIn.length || !this.nodeOut.length || this.code.substring(0, 1) === "T") return 0;

	// Households expanded into end uses (nrg_d_hhq, loaded asynchronously): nothing to compare while the
	// data is still loading, or when the dataset has no end-use data for this country and year
	if (this.code === "E6_1_1_3_2" && (!sankeyDB.isHouseholdsComposed || this.flowOut.value === 0)) return 0;
	var fMin = Math.min(Math.abs(this.flowIn.value), Math.abs(this.flowOut.value));
	var fMax = Math.max(Math.abs(this.flowIn.value), Math.abs(this.flowOut.value));
	if (fMax < 2 * dataNameSpace.drawFuelValueThreshold / thresh) return 0;
	var relDiff = 1. - (fMin / fMax);
	return (relDiff > thresh) ? relDiff : 0;
};



// protect global node drawing function by a NameSpace
nodeNameSpace = {

	// global node bookkeeping
	nodeListDrawn: {}, // keep track of all node instances drawn in the current view
	warningNodes: [], // container for all nodes that get a warning due to energy non-conservation
	// windowH: $(window).height(),

	// CORE node drawing function
	draw: function (canvas, n, ref) {
		var displayName = "", displayValue = "";
		var gapLabelDiagram = 3, gapNameValue = 2, gapLabelRight = 8;

		// draw each node only once
		if (!n.draw) return;
		n.draw = false;

		var nodeSize = Math.max(n.size(), 3 * dataNameSpace.drawFuelMinPixelSize);

		//calculate node positions
		var { ty, tx, wx, x, y, wy } = getNodePosition();

		var scaleRes = (dataNameSpace.isLargeRes || (labelboxNameSpace.titleOnly && labelboxNameSpace.valueOnly)) ? 1. : 1.5;
		var fontSize = scaleRes * dataNameSpace.nodeFontRel * imgHeight;
		var tyName = ty;
		var txLabel = tx;
		var tyValue = ty;
		var lineHeight = imgHeight / 80.

		if (n.reverse) {
			txLabel -= wx;
		};

		getLabelPosition();

		if (!labelboxNameSpace.titleOnly) {
			displayName = "none";
		};

		var nodeContainer = canvas
		.append("g")
		.attr("class", "node")
		.attr("font-size", fontSize + "px")
		.attr("style","font-family: Arial,sans-serif;")

		// add acccessibility to the sankey nodes
		.attr("aria-label", function () {
			return languageNameSpace.labels[n.code] + ", value: " + printNumber(n.value()) + " " + REF.unit + flagsAriaText(n.flags());
		})
		.attr("class", "node node_" + n.code)
		.attr("font-stretch", "normal")
		.attr("style", "font-family: Arial,sans-serif;")
		.attr("role", "group")
		.attr("tabindex", 0)
		.on("keydown", function () {
			var event = d3.event; // Get the event object
			if (event.key === "Enter") {
			  // Perform the desired action when the Enter key is pressed
			  console.log("Enter key pressed on node: " + languageNameSpace.labels[n.code]);
			}
		  })


		var labelNode = nodeContainer.append("text");
		var nameNode = labelNode.append('tspan');
		var valueNode = labelNode.append('tspan');

		// energy value string
		var energyValue = printNumber(n.value()) + " " + REF.unit;
		var energyValueId = "energyValue_" + n.code;

		//add label
		labelNode
		.attr("class", "labelNode");

		//add the node name (use distinct id to avoid duplicates)
		nameNode
		.attr("class", "nameNode")
		.attr("id", "energyName_" + n.code)
		.attr("x", txLabel)
		.attr("y", tyName)
		.attr("display", displayName)
		.text(n.name)




		.call(wrap);

		if (!labelboxNameSpace.valueOnly) {
			displayValue = "none";
		}

		//add the node value
		valueNode
			.attr("id", energyValueId)
			.attr("x", txLabel)
			.attr("y", tyValue)
			.attr("display", displayValue)
			.attr("class", "valueNode")
			.text(energyValue);

		// handle tiny nodes click area
		setAreaForTinyNode();

		//add visible node form corresponding to actual node size
		appendNodeArrowHead(x, y, wx, wy, 1, ref);

		function getNodePosition() {
			var x, y, wx, wy, tx, ty;
			if (n.vertical) {
				wx = n.thickness;
				wy = nodeSize;
				tx = n.position.x - n.thickness / 2.;
				ty = n.position.y;
				x = tx;
				y = ty - n.reverse * wy;
			} else {
				wx = nodeSize;
				wy = n.thickness;
				tx = n.position.x;
				ty = n.position.y - n.thickness / 2.;
				x = tx - n.reverse * wx;
				y = ty;
			};
			return { ty, tx, wx, x, y, wy };
		}

		function getLabelPosition() {
			// depth of the arrow tip beyond the node box (same proportions as getNodeShapePath)
			const tip = (size) => (size <= 25 ? 0.33 : 0.165) * size;
			switch (n.labelPosition) {
				case "B":
					tyName += wy + lineHeight + gapLabelDiagram;
					if (!n.vertical && n.code !== "N3") tyName += tip(wx);
					tyValue = tyName + lineHeight + gapNameValue;
					if (!labelboxNameSpace.titleOnly)
						tyValue = tyName;
					break;
				case "L":
					tyValue = tyName + lineHeight + gapNameValue;
					if (!labelboxNameSpace.titleOnly)
						tyValue -= lineHeight;
					break;
				case "R":
					txLabel += n.size() + gapLabelRight;
					tyValue = tyName + lineHeight + gapNameValue;
					if (!labelboxNameSpace.titleOnly)
						tyValue -= lineHeight;
					break;
				case "E_R":
					txLabel += wx + gapLabelDiagram;
					if (n.vertical && n.code !== "N3") txLabel += tip(wy);
					tyName += n.thickness / 2;
					tyValue = tyName + lineHeight + gapNameValue;
					if (!labelboxNameSpace.titleOnly)
						tyValue -= lineHeight;
					break;
				case "T":
					tyValue -= gapLabelDiagram;
					tyName = tyValue - lineHeight - gapNameValue;
					if (!labelboxNameSpace.valueOnly)
						tyName += lineHeight;
					break;
				default:
					fatal("nodeNameSpace.draw: unknown position tag = " + n.labelPosition);
			};
		}

		function setAreaForTinyNode() {
			if (wx < dataNameSpace.nodeSizeMin || wy < dataNameSpace.nodeSizeMin) {
				var xx, yy, wxx, wyy;
				if (n.vertical) {
					xx = x;
					wxx = wx;
					yy = y + (nodeSize - dataNameSpace.nodeSizeMin) / 2;
					wyy = dataNameSpace.nodeSizeMin;
				} else {
					xx = x + (nodeSize - dataNameSpace.nodeSizeMin) / 2;
					wxx = dataNameSpace.nodeSizeMin;
					yy = y;
					wyy = wy;
				};

				//add invisible node area for clicking
				appendNodeArrowHead(xx, yy, wxx, wyy, 0, ref);
			};
		}

		function appendNodeArrowHead(x, y, wx, wy, opacity, ref) {
			var isDragging = false;


			const graphMouseDown = function () {
				initDragPosition = { "translateX": REF.translateX, "translateY": REF.translateY };
				currentDragPosition = { "translateX": REF.translateX, "translateY": REF.translateY };
				$(window).mousemove(function () {
					isDragging = true;
					$("path").css({ cursor: "move" });
					$(window).unbind("mousemove");
				});
			};
			const graphMouseUp = function () {
				var isChrome = !!window.chrome && !!window.chrome.webstore; //Detect Chrome browser to avoid the bug of double clicking on a node to open node menu
				if (!isChrome) { //others browsers
					var wasDragging = isDragging;
					isDragging = false;
					$("path").css({ cursor: "" });
					$(window).unbind("mousemove");
					if (!wasDragging) { nodeboxNameSpace.nodeDialogBox(n); }
				} else { //Workaround for Chrome bug https://bugs.chromium.org/p/chromium/issues/detail?id=161464
					currentDragPosition = { "translateX": REF.translateX, "translateY": REF.translateY };
					if (initDragPosition.translateX != currentDragPosition.translateX || initDragPosition.translateY != currentDragPosition.translateY) {
						$('path').css({ 'cursor': '' });
						$(window).unbind("mousemove");
						initDragPosition = { "translateX": currentDragPosition.translateX, "translateY": currentDragPosition.translateY };
					} else {
						nodeboxNameSpace.nodeDialogBox(n);
						$("path").css({ cursor: "" });
						$(window).unbind("mousemove");
					}
				}
			};

			var pathPoly = getNodeShapePath(wy, x, wx, y);
			var nodeClass = n.code + ref;
			// opacity = .5;

			var pathEl = nodeContainer
				.append("path")
				.attr("d", pathPoly.join(" "))
				.attr("class", nodeClass)
				.style("opacity", opacity)
				.style("fill", "black")
				.on("mousedown", graphMouseDown)
				.on("mouseup", graphMouseUp);

			// Only assign the stable id to the visible node shape to avoid duplicate IDs
			if (opacity > 0.5) {
				pathEl.attr("id", "node_" + n.code);
			}
				// .append("title")
				// .text(function () {
				// 	var value = `${n.name}: ${energyValue}`;
				// 	return value;
				// });
				

	const svgPath = d3.select("#node_" + n.code);
  
	const argsTooltip = {
	  material: [n.name],
	  value: [printNumber(n.value()) + " " + REF.unit],
	  name: [n.name],
	  flags: n.flags(),
	};
  
	svgPath.on("mousemove", handleTooltip);
	svgPath.on("focus", handleTooltip);
	svgPath.on("mouseout", hideTooltipSankey);
	svgPath.on("blur", hideTooltipSankey);

	  function handleTooltip(e) {
		showTooltipNode(
		  d3.event,
		  argsTooltip.value,
		  argsTooltip.material,
		  argsTooltip.name,
		  argsTooltip.flags
		)
	  } 

  

		};

		function getNodeShapePath(wy, x, wx, y) {
			var bottom_y = y + wy;
			var right_x = x + wx;
			var pathPoly = [];

			if (n.code === "N3") {
				backwardArrowhead();
			} else if (n.vertical) {
				forwardArrowhead();
			} else {
				downwardArrowhead();
			}

			return pathPoly;

			function downwardArrowhead() {
				var arrowPeak_wx = wx / 2;
				var arrowPeak_wy = wx <= 25 ? (wx / 2) * 0.66 : (wx / 2) * 0.33; // make chevron sharper for thinner nodes

				pathPoly.push("M", x, y);
				pathPoly.push("V", bottom_y);
				pathPoly.push("l", arrowPeak_wx, arrowPeak_wy);
				pathPoly.push("L", right_x, bottom_y);
				pathPoly.push("V", y);
				pathPoly.push("Z");
			}

			function backwardArrowhead() {
				var arrowPeak_wx = wy <= 25 ? (wy / 2) * 0.66 : (wy / 2) * 0.33; // make chevron sharper for thinner nodes
				var arrowPeak_wy = wy / 2;

				pathPoly.push("M", x, y);
				pathPoly.push("l", -arrowPeak_wx, arrowPeak_wy);
				pathPoly.push("L", x, bottom_y);
				pathPoly.push("H", right_x);
				pathPoly.push("V", y);
				pathPoly.push("Z");
			}

			function forwardArrowhead() {
				var arrowPeak_wx = wy <= 25 ? (wy / 2) * 0.66 : (wy / 2) * 0.33; // make chevron sharper for thinner nodes
				var arrowPeak_wy = wy / 2;

				pathPoly.push("M", x, y);
				pathPoly.push("H", right_x);
				pathPoly.push("l", arrowPeak_wx, arrowPeak_wy);
				pathPoly.push("L", right_x, bottom_y);
				pathPoly.push("H", x);
				pathPoly.push("Z");
			}
		}

		//drawing node label in different lines
		function wrap(text) {
			//the label for transformation nodes and external right nodes will be in one line
			if (n.labelPosition !== "E_R" && n.code.substring(0, 2) !== "T2" && n.code !== "N3" && n.code !== "E4") {
				text.each(function () {
					var lineWidth = 0;
					var label = d3.select(this),
					words = label.text().split(/\s+/),
					word,
					line = [],
					lineHeight = scaleRes * imgHeight / 80.,
					y = parseFloat(label.attr("y")),
					x = parseFloat(label.attr("x")),
					tspan = label.text(null).append("tspan"),
					maxAllowedWidth = imgHeight / 7.;
					var top = (n.labelPosition === "T" || n.labelPosition === "L" || n.labelPosition === "R");
					var boxLines = [], boxWidth = (labelboxNameSpace.valueOnly) ? energyValue.visualLength(fontSize) : 0;

					// parse all words and split them into several lines, depending on allowed width
					while (word = words.shift()) {
						line.push(word);
						lineWidth = line.join(" ").visualLength(fontSize);
						if (lineWidth > maxAllowedWidth) {
							line.pop();
							boxLines.push(line);
							line = [word];
							lineWidth = word.visualLength(fontSize);
						};
						boxWidth = Math.max(boxWidth, lineWidth);
					};
					boxLines.push(line);
					if (top) boxLines.reverse();

					// shift x position to the left for selected nodes and aggregation states
					if ((n.code == "N1")
						|| (n.code == "N6_1" && !dataNameSpace.isFinalConsumptionDisaggregated)
						|| (n.code == "N2_1")) {
						x -= boxWidth * 0.6;
						txLabel = x;
					} else if (n.labelPosition === "L") {
						x -= boxWidth + 15;
						txLabel = x;
					};

					// loop over each line and add it as text string to label
					$.each(boxLines, function (il, l) {
						tspan = label.append("tspan")
							.attr("x", x)
							.attr("y", y + (1 - 2 * top) * il * lineHeight)
							.text(l.join(" "))
						;
					});


					// reference y correction for labels growing downwards
					if (!top && labelboxNameSpace.titleOnly) tyValue += (boxLines.length - 1) * lineHeight;
				});
			};
		};
	}
};

function getNodeName(id) {
	return languageNameSpace.labels[id];
};

// Labels go into one top layer with a white outline, so no node or flow is drawn over them,
// then a label that still collides is nudged to the nearest free place.
function arrangeLabels(zoomGroup) {
	const root = zoomGroup.node ? zoomGroup.node() : zoomGroup;
	const svgNS = "http://www.w3.org/2000/svg";
	const layer = document.createElementNS(svgNS, "g");
	const attributes = {
		class: "label-layer", "aria-hidden": "true", "pointer-events": "none",
		"paint-order": "stroke", stroke: "#fff", "stroke-width": "3", "stroke-linejoin": "round",
	};
	Object.entries(attributes).forEach(([name, value]) => layer.setAttribute(name, value));

	const labels = [];
	root.querySelectorAll("g.node").forEach((node) => {
		node.querySelectorAll(":scope > text").forEach((text) => {
			const holder = document.createElementNS(svgNS, "g");
			["font-size", "style", "font-stretch"].forEach((name) => {
				if (node.hasAttribute(name)) holder.setAttribute(name, node.getAttribute(name));
			});
			holder.appendChild(text);
			layer.appendChild(holder);
			labels.push(text);
		});
	});
	root.appendChild(layer);

	// what a label should not cover: node shapes, points along the wider flows, other labels
	const rect = (b) => ({ x1: b.x, y1: b.y, x2: b.x + b.width, y2: b.y + b.height });
	const area = (a, b) =>
		Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) *
		Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
	const shapes = [...root.querySelectorAll("g.node > path[id]")].map((p) => rect(p.getBBox()));
	root.querySelectorAll("g.flow path").forEach((path) => {
		const width = parseFloat(getComputedStyle(path).strokeWidth) || 0;
		if (width < 4) return; // thin lines stay readable behind the outline
		const length = path.getTotalLength();
		const step = Math.max(width / 2, 4);
		for (let d = 0; d <= length; d += step) {
			const p = path.getPointAtLength(d);
			shapes.push({ x1: p.x - width / 2, y1: p.y - width / 2, x2: p.x + width / 2, y2: p.y + width / 2 });
		}
	});

	// offsets in label line heights / widths, nearest first
	const offsets = [[0, 0]];
	[0, -0.5, 0.5, -1, 1].forEach((x) =>
		[0, -0.5, 0.5, -1, 1, -1.5, 1.5, -2, 2, -3, 3].forEach((y) => (x || y) && offsets.push([x, y])));
	offsets.sort((a, b) => Math.hypot(a[0] * 3, a[1]) - Math.hypot(b[0] * 3, b[1]));

	const placed = [];
	labels.forEach((text) => {
		const box = text.getBBox();
		if (!box.width) return;
		const line = parseFloat(getComputedStyle(text).fontSize) || 10;
		let best;
		for (const [ox, oy] of offsets) {
			const dx = ox * box.width / 2, dy = oy * line;
			const r = rect({ x: box.x + dx, y: box.y + dy, width: box.width, height: box.height });
			// covering another label is far worse than covering a shape
			const cost = placed.reduce((sum, other) => sum + 20 * area(r, other), 0) +
				shapes.reduce((sum, other) => Math.max(sum, area(r, other)), 0);
			const score = cost + 0.5 * Math.hypot(dx, dy);
			if (!best || score < best.score) best = { score, cost, dx, dy, r };
			if (cost === 0) break;
		}
		if (best.dx || best.dy) text.setAttribute("transform", `translate(${best.dx},${best.dy})`);
		placed.push(best.r);
	});
}
