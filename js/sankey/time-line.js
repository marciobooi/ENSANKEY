var timelineNameSpace = {
    totalWidth: 0,
    firstYearTimeLine: 0,
    lastYearTimeLine: 0,
    nbYears: 0,
    isAutoplayStarted: false,
    isAutoplayLoaded: false,
    isAutoplayStopped: false,
    animationYear: 0,
    timer: null,

    getFirstAndLastYears: function () {
        this.firstYearTimeLine = parseInt(timeSeries[0]);
        this.lastYearTimeLine = parseInt(timeSeries[timeSeries.length - 1]);
        return {
            firstYear: this.firstYearTimeLine,
            lastYear: this.lastYearTimeLine,
        };
    },

    constructTimeline: function () {
        this.getFirstAndLastYears();
        this.nbYears = this.lastYearTimeLine - this.firstYearTimeLine + 1;

        $("#timeline-slider").slider({
            min: this.firstYearTimeLine,
            max: this.lastYearTimeLine,
            step: 1,
            create: function() {
                var handle = $("#timeline-slider .ui-slider-handle");
                handle.append('<div id="sliderTimePeriod"><span>' + REF.year + '</span></div>');
                try {
                    var min = $(this).slider('option', 'min');
                    var max = $(this).slider('option', 'max');
                    var val = $(this).slider('value');
                    // set ARIA on the handle(s)
                    handle.attr('role', 'slider');
                    handle.attr('aria-orientation', 'horizontal');
                    handle.attr('aria-valuemin', min);
                    handle.attr('aria-valuemax', max);
                    handle.attr('aria-valuenow', val);
                    handle.attr('aria-label', languageNameSpace.labels['YEAR_SLIDER'] || 'Year slider');
                } catch (e) {}
                $(this).slider('value', REF.year);

                // Add the grey background for the part of the slider after the handle
                var slider = $(this);
                slider.append('<div class="ui-slider-range ui-slider-range-after"></div>');
                timelineNameSpace.updateFillingLine();
            },
            slide: function(event, ui) {
                timelineNameSpace.updateTimeline(ui.value);
                $("#sliderTimePeriod span").text(ui.value); // Update the year display
                timelineNameSpace.updateFillingLine();
            },
            change: function(event, ui) {
                timelineNameSpace.updateFillingLine();
            },stop: (event, ui) => {               
                REF.year = ui.value;
				let el = $("span.sankey-category.geo");
				let subTitle = el.text();
				subTitle = subTitle.replace(/\d{4}/g, "");
				subTitle += " " + REF.year;
				el.text(subTitle);                
            },
			animate: "slow"
        });

        // Autoplay button functionality
        $("#autoplay-start").on("click", function() {
            if (timelineNameSpace.isAutoplayStarted) {
                timelineNameSpace.stopAutoplayTimeline();
            } else {
                timelineNameSpace.initAutoplayTimeline();
            }
        });

        // Call disableTimeLine to apply the necessary disabling logic
        this.disableTimeLine(1995); // Example: Disable years before 1995

        // Ensure the filling line is updated at the start
        this.updateFillingLine();
    },

    updateTimeline: function(year) {
        REF.year = year;
        // Update your content here based on the year
        // For example, 
        sankeyNameSpace.drawDiagramFromSankeyDB(year);
    },

    // Play redraws the one diagram for every step: zoom, pan and listeners stay as they are
    startAutoplayTimeline: function () {
        this.isAutoplayLoaded = true;
        this.isAutoplayStarted = true;
        this.isAutoplayStopped = false;
        this.updateAutoplayButton();

        const last = Number(timeSeries[timeSeries.length - 1]);
        let year = this.animationYear == 0 || this.animationYear >= last
            ? Number(timeSeries[0])
            : this.animationYear;

        $("#diagramYearInfo").html(year).fadeIn(1000);

        const step = () => {
            if (year % 1 === 0) {
                this.animationYear = year;
                $("#diagramYearInfo").html(year);
                $("#" + year).trigger("click");
                $("#timeline-slider").slider("value", year);
                $("#sliderTimePeriod span").text(year);
                this.updateFillingLine();
                this.updateTitleYear(year);
            }
            // half years are interpolated between the two years
            REF.year = year % 1 === 0 ? String(year) : year.toFixed(2);
            sankeyNameSpace.drawDiagramFromSankeyDB();

            if (year >= last) {
                this.stopAutoplayTimeline();
                $("#autoplay-start").focus();
                return;
            }
            year = Number((year + 1 / dataNameSpace.nbFrames).toFixed(2));
            this.timer = setTimeout(step, dataNameSpace.freqFrames * 4);
        };

        this.timer = setTimeout(step, dataNameSpace.freqFrames * 4);
    },

    // stop on the last whole year shown, so diagram, slider, title and URL agree
    stopAutoplayTimeline: function () {
        if (!this.isAutoplayStarted) return;
        this.resetAutoplayTimeline();
        sankeyNameSpace.drawDiagramFromSankeyDB();
    },

    updateAutoplayButton: function () {
        const timeBtnIcon = $("#autoplay-start > i");
        if (this.isAutoplayStarted) {
            $(timeBtnIcon).removeClass("fa-play").addClass("fa-stop");
            $("#autoplay-start").attr("aria-label", languageNameSpace.labels['STOP_ANIMATION']);
        } else {
            $(timeBtnIcon).removeClass("fa-stop").addClass("fa-play");
            $("#autoplay-start").attr("aria-label", languageNameSpace.labels['START_ANIMATION']);
        }
    },

    disableTimeLine: function (countryFirstYear) {
        countryFirstYear = parseInt(countryFirstYear, 10);
        let diffYears = countryFirstYear - this.firstYearTimeLine;

        if (diffYears > 0) {
            for (let i = this.firstYearTimeLine; i < countryFirstYear; i++) {
                $(`#timeline-slider`).find(`.ui-slider-handle`).attr("data-year-disabled", i);
            }

            if (REF.year < countryFirstYear) {
                REF.year = countryFirstYear;
                $("#timeline-slider").slider("value", REF.year);
                $("#sliderTimePeriod span").text(REF.year);
            }
        }

        this.updateFillingLine();
    },

    updateFillingLine: function () {
        const handle = $("#timeline-slider .ui-slider-handle");
        const handlePosition = handle.position().left;
        const sliderWidth = $("#timeline-slider").width();

        $(".ui-slider-range").css({
            width: handlePosition + 'px'
        });

        $(".ui-slider-range-after").css({
            left: handlePosition + 'px',
            width: (sliderWidth - handlePosition) + 'px'
        });
    },

	updateTitleYear: function (year) {
		const el = $("span.sankey-category.geo");
		el.text(el.text().replace(/\s*\d{4}\s*$/, "") + " " + year);
	},

	// end the animation without drawing (callers that change the diagram redraw it themselves)
	resetAutoplayTimeline: function () {
		clearTimeout(this.timer);
		this.isAutoplayStarted = false;
		this.isAutoplayLoaded = false;
		this.isAutoplayStopped = true;
		this.updateAutoplayButton();
		$("#diagramYearInfo").fadeOut(1000);

		if (this.animationYear) {
			REF.year = String(this.animationYear);
			$("#timeline-slider").slider("value", this.animationYear);
			$("#sliderTimePeriod span").text(this.animationYear);
			this.updateFillingLine();
			this.updateTitleYear(this.animationYear);
		}
	},

    initAutoplayTimeline: function () {
        this.startAutoplayTimeline();
    }
};
