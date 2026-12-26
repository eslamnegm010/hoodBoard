/* ===== i18n.js ===== */
(function (HB) {
  'use strict';

  const DICT = {
    ar: {
      'app.brand': 'HoodBoard',
      'app.documentTitle': 'HoodBoard',
      'splash.loading': 'جاري تجهيز الاستوديو...',
      'save.saved': 'محفوظ',
      'save.saving': 'جاري الحفظ...',
      'save.error': 'خطأ في الحفظ',
      'view.focus': 'تركيز',
      'view.board': 'لوح متصل',
      'export.menu': 'تصدير',
      'export.png': 'تصدير الشريحة الحالية (PNG)',
      'export.pdf': 'تصدير العرض الكامل (PDF)',
      'export.json': 'تصدير مساحة العمل (.json)',
      'export.importJson': 'استيراد مساحة عمل (.json)',
      'export.preparing': 'جاري تجهيز ملف العرض...',
      'export.renderingSlide': 'جاري معالجة الشريحة {current} من {total}...',
      'export.successPng': 'تم تصدير الشريحة الحالية كصورة PNG',
      'export.successPdf': 'تم تصدير العرض الكامل بصيغة PDF بنجاح',
      'export.successJson': 'تم تصدير ملف مساحة العمل بنجاح',
      'export.error': 'تعذر إتمام عملية التصدير',
      'filmstrip.title': 'الشرائح',
      'filmstrip.moveUp': 'نقل لأعلى',
      'filmstrip.moveDown': 'نقل لأسفل',
      'filmstrip.delete': 'حذف الشريحة',
      'empty.title': 'استوديو HoodBoard التنفيذي',
      'empty.subtitle': 'اسحب الصور أو لقطات الشاشة وأفلتها هنا لبناء عرض تقديمي تفاعلي مع شروحات متسلسلة عبر الزمن.',
      'empty.uploadBtn': 'رفع صور أو ملف PDF',
      'empty.demoBtn': 'تحميل عرض تجريبي تنفيذي',
      'empty.formats': 'يدعم PDF · PNG · JPG · WebP · SVG بدقة عالية دون اقتصاص',
      'stage.fit': 'ملاءمة',
      'subbar.stroke': 'السُمك',
      'subbar.fill': 'تعبئة شفافة',
      'subbar.redactBlur': 'تمويه',
      'subbar.redactSolid': 'طمس صلب',
      'subbar.spotlightRect': 'مستطيل',
      'subbar.spotlightCircle': 'دائري',
      'subbar.spotlightClose': 'إغلاق',
      'subbar.textBackdrop': 'خلفية',
      'subbar.deleteSelected': 'حذف',
      'subbar.reopen': 'الألوان والخصائص',
      'tooltip.hideSubbar': 'إخفاء شريط الألوان والخصائص',
      'tooltip.showSubbar': 'إظهار شريط الألوان والخصائص',
      'drop.overlayText': 'أفلت الصور أو ملفات PDF لإضافتها إلى العرض',
      'inspector.title': 'خطوات الشرح',
      'inspector.empty': 'لا توجد شروحات على هذه الشريحة بعد. اختر أداة من الشريط السفلي للبدء.',
      'inspector.showStep': 'إظهار الخطوة',
      'inspector.hideStep': 'إخفاء الخطوة',
      'inspector.deleteStep': 'حذف الخطوة',
      'inspector.moveUp': 'تحريك لأعلى',
      'inspector.moveDown': 'تحريك لأسفل',
      'zen.exit': 'إنهاء العرض',
      'zen.showControls': 'إظهار التحكم',
      'lightbox.title': 'منصة تنظيم الشرائح',
      'lightbox.add': 'إضافة صور',
      'lightbox.portrait': 'طولي',
      'lightbox.landscape': 'عرضي',
      'snapshots.title': 'نقاط الحفظ (Snapshots)',
      'snapshots.placeholder': 'اسم نقطة الحفظ (مثال: نسخة اجتماع مجلس الإدارة)',
      'snapshots.saveBtn': 'حفظ نسخة',
      'snapshots.load': 'استعادة',
      'snapshots.rename': 'إعادة تسمية',
      'snapshots.delete': 'حذف',
      'snapshots.empty': 'لا توجد نقاط حفظ محفوظة بعد.',
      'snapshots.meta': '{slides} شرائح · {steps} شروحات',
      'snapshots.savedToast': 'تم حفظ نقطة الحفظ بنجاح',
      'snapshots.loadedToast': 'تمت استعادة نقطة الحفظ',
      'snapshots.deletedToast': 'تم حذف نقطة الحفظ',
      'snapshots.renamedToast': 'تمت إعادة تسمية نقطة الحفظ',
      'board.editSlide': 'تعديل الشريحة',
      'confirm.ok': 'تأكيد',
      'confirm.cancel': 'إلغاء',
      'confirm.resetSlideTitle': 'مسح شروحات الشريحة',
      'confirm.resetSlideMsg': 'هل تريد مسح جميع الشروحات عن الشريحة الحالية؟ يمكنك التراجع عبر زر التراجع.',
      'confirm.resetAllTitle': 'مسح شروحات جميع الشرائح',
      'confirm.resetAllMsg': 'هل تريد مسح الشروحات من كافة شرائح العرض؟ سيتم الاحتفاظ بالصور الأصلية فقط.',
      'confirm.deleteSlideTitle': 'حذف الشريحة',
      'confirm.deleteSlideMsg': 'تحتوي هذه الشريحة على شروحات. هل أنت متأكد من حذفها؟',
      'confirm.deleteSnapshotTitle': 'حذف نقطة الحفظ',
      'confirm.deleteSnapshotMsg': 'هل تريد حذف نقطة الحفظ هذه نهائياً؟',
      'confirm.importTitle': 'استيراد مساحة عمل',
      'confirm.importMsg': 'سيتم استبدال العرض الحالي بمساحة العمل المستوردة. هل تريد المتابعة؟',
      'tool.select': 'تحديد وتحريك (V)',
      'tool.laser': 'مؤشر الليزر (L)',
      'tool.spotlight': 'بقعة الضوء (S)',
      'tool.pen': 'قلم حر (P)',
      'tool.highlighter': 'قلم تمييز (H)',
      'tool.dashed': 'خط متقطع (D)',
      'tool.rect': 'مستطيل (R)',
      'tool.ellipse': 'دائرة / بيضاوي (O)',
      'tool.line': 'خط مستقيم (N)',
      'tool.arrow': 'سهم توجيهي (A)',
      'tool.pin': 'دبوس مرقّم (M)',
      'tool.redact': 'طمس بيانات حساسة (X)',
      'tool.text': 'نص حر (T)',
      'tool.eraser': 'ممحاة عنصر (E)',
      'step.pen': 'رسم حر',
      'step.highlighter': 'تمييز',
      'step.dashed': 'مسار متقطع',
      'step.rect': 'مستطيل',
      'step.ellipse': 'بيضاوي',
      'step.line': 'خط مستقيم',
      'step.arrow': 'سهم توجيهي',
      'step.pin': 'دبوس #{num}',
      'step.redact': 'طمس بيانات',
      'step.text': 'تعليق نصي',
      'tooltip.toggleFilmstrip': 'إظهار / إخفاء شريط الشرائح',
      'tooltip.toggleInspector': 'إظهار / إخفاء مفتش الخطوات',
      'tooltip.viewFocus': 'وضع التركيز والتحرير',
      'tooltip.viewBoard': 'وضع اللوح المتصل',
      'tooltip.lightbox': 'منصة فرز الشرائح (Lightbox)',
      'tooltip.snapshots': 'إدارة نقاط الحفظ',
      'tooltip.undo': 'تراجع (Ctrl+Z)',
      'tooltip.redo': 'إعادة (Ctrl+Y)',
      'tooltip.resetSlide': 'مسح شروحات الشريحة',
      'tooltip.resetAll': 'مسح شروحات الكل',
      'tooltip.exportMenu': 'خيارات التصدير والاستيراد',
      'tooltip.zenMode': 'وضع العرض المسرحي (Zen)',
      'tooltip.themeToggle': 'تبديل المظهر الداكن / الفاتح',
      'tooltip.language': 'تبديل لغة الواجهة (عربي / English)',
      'tooltip.addSlides': 'إضافة شرائح صور',
      'tooltip.prevSlide': 'الشريحة السابقة',
      'tooltip.nextSlide': 'الشريحة التالية',
      'tooltip.zoomOut': 'تصغير',
      'tooltip.zoomIn': 'تكبير',
      'tooltip.zoomFit': 'ملاءمة الشاشة',
      'tooltip.replayPlay': 'تشغيل تسلسل الشروحات',
      'tooltip.replayPause': 'إيقاف مؤقت',
      'tooltip.replayPrev': 'الخطوة السابقة',
      'tooltip.replayNext': 'الخطوة التالية',
      'tooltip.replaySpeed': 'تبديل سرعة التشغيل',
      'tooltip.customColor': 'لون مخصص',
      'tooltip.bold': 'عريض',
      'tooltip.italic': 'مائل',
      'tooltip.alignRight': 'محاذاة لليمين',
      'tooltip.alignCenter': 'توسيط',
      'tooltip.alignLeft': 'محاذاة لليسار',
      'tooltip.deleteSelected': 'حذف العنصر المحدد',
      'toast.slidesAdded': 'تمت إضافة {count} شرائح بنجاح',
      'toast.demoLoaded': 'تم تحميل العرض التنفيذي التجريبي',
      'toast.slideReset': 'تم مسح شروحات الشريحة الحالية',
      'toast.allReset': 'تم مسح شروحات جميع الشرائح',
      'toast.importSuccess': 'تم استيراد مساحة العمل بنجاح',
      'toast.importError': 'ملف مساحة العمل غير صالح',
      'toast.nothingToUndo': 'لا توجد خطوات للتراجع',
      'toast.nothingToRedo': 'لا توجد خطوات للإعادة',
      'toast.noSlides': 'أضف شريحة واحدة على الأقل أولاً',
      // Unified underscore aliases for cross-module calls
      'tool_pen': 'قلم حر',
      'tool_highlighter': 'قلم تمييز',
      'tool_dashed': 'خط متقطع',
      'tool_rect': 'مستطيل',
      'tool_ellipse': 'دائرة / بيضاوي',
      'tool_line': 'خط مستقيم',
      'tool_arrow': 'سهم توجيهي',
      'tool_pin': 'دبوس مرقّم',
      'tool_redact': 'طمس بيانات',
      'tool_text': 'تعليق نصي',
      'toast_image_error': 'تعذر تحميل صورة الشريحة',
      'step_move_up': 'تحريك لأعلى',
      'step_move_down': 'تحريك لأسفل',
      'step_toggle_visibility': 'إظهار / إخفاء',
      'step_delete': 'حذف الخطوة',
      'toast_no_steps': 'لا توجد شروحات مرئية للتشغيل على هذه الشريحة',
      'board_steps_count': '{count} خطوات',
      'board_edit_slide': 'تعديل الشريحة',
      'lightbox_empty': 'لا توجد شرائح بعد. أضف صوراً للبدء.',
      'orient_portrait': 'طولي',
      'orient_landscape': 'عرضي',
      'delete_slide': 'حذف الشريحة',
      'snapshots_empty': 'لا توجد نقاط حفظ محفوظة بعد.',
      'toast_snapshot_renamed': 'تمت إعادة تسمية نقطة الحفظ',
      'snapshot_load': 'استعادة',
      'toast_snapshot_loaded': 'تمت استعادة نقطة الحفظ بنجاح',
      'snapshot_rename': 'إعادة تسمية',
      'snapshot_delete': 'حذف',
      'confirm_delete_snapshot_title': 'حذف نقطة الحفظ',
      'confirm_delete_snapshot_msg': 'هل تريد حذف نقطة الحفظ هذه نهائياً؟',
      'btn_delete': 'حذف',
      'toast_snapshot_deleted': 'تم حذف نقطة الحفظ',
      'confirm_reset_slide_title': 'مسح شروحات الشريحة',
      'confirm_reset_slide_msg': 'هل تريد مسح جميع الشروحات عن الشريحة الحالية؟ يمكنك التراجع عبر زر التراجع.',
      'btn_reset': 'مسح الشريحة',
      'toast_slide_reset': 'تم مسح شروحات الشريحة الحالية',
      'confirm_reset_all_title': 'مسح شروحات جميع الشرائح',
      'confirm_reset_all_msg': 'هل تريد مسح الشروحات من كافة شرائح العرض؟ سيتم الاحتفاظ بالصور الأصلية فقط.',
      'btn_reset_all': 'مسح الكل',
      'toast_all_reset': 'تم مسح شروحات جميع الشرائح',
      'toast_import_error': 'ملف مساحة العمل غير صالح',
      'toast_demo_loaded': 'تم تحميل العرض التنفيذي التجريبي',
      'toast_snapshot_saved': 'تم حفظ نقطة الحفظ بنجاح',
      'toast_no_valid_images': 'يرجى اختيار ملفات صور صالحة',
      'toast_image_load_error': 'تعذر تحميل الصور المحددة',
      'toast_images_added': 'تمت إضافة {count} شرائح بنجاح',
      'confirm_delete_slide_title': 'حذف الشريحة',
      'confirm_delete_slide_msg': 'تحتوي هذه الشريحة على {count} خطوات شرح. هل تريد حذفها؟',
      'slide_move_prev': 'نقل لأعلى',
      'slide_move_next': 'نقل لأسفل',
      'toast_no_slides_export': 'لا توجد شرائح للتصدير',
      'toast_export_error': 'تعذر إتمام عملية التصدير',
      'export_rendering_png': 'جاري تجهيز صورة عالية الدقة (PNG)...',
      'export_complete': 'اكتمل التصدير!',
      'toast_png_exported': 'تم تصدير الشريحة الحالية بصيغة PNG',
      'toast_jspdf_missing': 'مكتبة PDF غير متوفرة حالياً',
      'export_pdf_progress': 'جاري تجهيز الشريحة {current} من {total}...',
      'toast_pdf_exported': 'تم تصدير العرض الكامل بصيغة PDF بنجاح',
      // Executive studio toolbar, popovers, stamps & presets
      'tool.hand': 'تحريك اللوحة (Space)',
      'tool.marker': 'قلم عريض (B)',
      'tool.shapes': 'الأشكال الهندسية',
      'tool.stamp': 'الأختام التنفيذية',
      'tool.triangle': 'مثلث',
      'tool.diamond': 'معيّن',
      'tool.doubleArrow': 'سهم مزدوج',
      'tool_marker': 'قلم عريض',
      'tool_triangle': 'مثلث',
      'tool_diamond': 'معيّن',
      'tool_doubleArrow': 'سهم مزدوج',
      'tool_stamp': 'ختم تنفيذي',
      'step.marker': 'خط عريض',
      'step.triangle': 'مثلث',
      'step.diamond': 'معيّن',
      'step.doubleArrow': 'سهم مزدوج',
      'step.stamp': 'ختم تنفيذي',
      'popover.shapes': 'الأشكال الهندسية والخطوط',
      'popover.stamps': 'الأختام التنفيذية',
      'popover.colors': 'استوديو الألوان',
      'colors.accents': 'ألوان مميزة',
      'colors.neutrals': 'درجات محايدة',
      'colors.pastels': 'ألوان باستيل',
      'colors.recent': 'المستخدمة مؤخراً',
      'colors.custom': 'لون مخصص',
      'colors.opacity': 'الشفافية',
      'stamp.check': 'معتمد',
      'stamp.cross': 'مرفوض',
      'stamp.star': 'أولوية',
      'stamp.alert': 'تنبيه',
      'subbar.presetSave': 'حفظ كقالب',
      'subbar.fillNone': 'بلا',
      'subbar.fillTranslucent': 'شفاف',
      'subbar.fillSolid': 'صلب',
      'subbar.strokeSolid': 'متصل',
      'subbar.strokeDashed': 'متقطع',
      'subbar.strokeDotted': 'منقّط',
      'subbar.redactPixelate': 'بكسلة',
      'subbar.duplicate': 'تكرار',
      'subbar.bringFront': 'تقديم للأمام',
      'subbar.sendBack': 'إرسال للخلف',
      'tooltip.underline': 'تسطير',
      'tooltip.fontDec': 'تصغير الخط',
      'tooltip.fontInc': 'تكبير الخط',
      'tooltip.colorStudio': 'استوديو الألوان والشفافية',
      'tooltip.duplicate': 'تكرار العنصر المحدد',
      'tooltip.bringFront': 'تقديم للأمام',
      'tooltip.sendBack': 'إرسال للخلف',
      'tooltip.savePreset': 'حفظ الإعداد الحالي في القالب النشط',
      'tooltip.fullscreen': 'ملء الشاشة الكامل (F)',
      'tooltip.zenHideHud': 'إخفاء جميع الأشرطة (U)',
      'tooltip.zenShowHud': 'إظهار شريط التحكم (U)',
      'tooltip.zenToggleTools': 'إظهار / إخفاء شريط الأدوات الجانبي',
      'tooltip.installApp': 'تثبيت كتطبيق على الشاشة الرئيسية',
      'install.title': 'تثبيت HoodBoard كتطبيق',
      'install.btnLabel': 'تنزيل كتطبيق',
      'install.homeBannerBtn': 'تنزيل HoodBoard كتطبيق على جهازك',
      'install.subtitle': 'أضفه إلى الشاشة الرئيسية للتابلت ليعمل بملء الشاشة كتطبيق مستقل بدون شريط المتصفح.',
      'install.nativeBtn': 'تثبيت التطبيق الآن',
      'install.iosHeading': 'خطوات التثبيت على iPad / Safari:',
      'install.iosStep1': 'اضغط على أيقونة المشاركة (Share) في شريط Safari.',
      'install.iosStep2': 'اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen) ثم اضغط «إضافة».',
      'install.genericHeading': 'خطوات التثبيت على التابلت أو المتصفح:',
      'install.genericStep1': 'افتح قائمة المتصفح (⋮) أو أيقونة التثبيت في شريط العنوان.',
      'install.genericStep2': 'اختر «تثبيت التطبيق» (Install App) أو «إضافة إلى الشاشة الرئيسية».',
      'install.installedToast': 'تم تثبيت HoodBoard كتطبيق بنجاح!',
      'toast.presetSaved': 'تم حفظ إعدادات القلم في القالب',
      'toast.duplicated': 'تم تكرار العنصر بنجاح',
      'pdf_importing_progress': 'جاري استيراد صفحة PDF {current} من {total}...',
      'toast_pdf_imported': 'تم استيراد {count} صفحات من ملف PDF بنجاح',
      'toast_pdf_import_error': 'تعذر قراءة ملف PDF',
      'tooltip.projects': 'مكتبة المشاريع والتبديل بينها',
      'projects.title': 'مشاريعي',
      'projects.untitled': 'مشروع بدون اسم',
      'projects.newBtn': 'مشروع جديد',
      'projects.openLibrary': 'مشاريعي المحفوظة',
      'projects.searchPlaceholder': 'ابحث في المشاريع...',
      'projects.activeBadge': 'المشروع النشط',
      'projects.openBtn': 'فتح',
      'projects.rename': 'إعادة تسمية',
      'projects.duplicate': 'نسخ',
      'projects.delete': 'حذف',
      'projects.empty': 'لا توجد مشاريع محفوظة بعد. ابدأ بإنشاء مشروع جديد أو رفع شرائح.',
      'projects.noMatches': 'لا توجد مشاريع مطابقة لبحثك.',
      'projects.meta': '{slides} شرائح · {steps} شروحات',
      'projects.createdToast': 'تم إنشاء مشروع جديد بنجاح',
      'projects.openedToast': 'تم فتح المشروع "{name}"',
      'projects.renamedToast': 'تمت إعادة تسمية المشروع بنجاح',
      'projects.duplicatedToast': 'تم إنشاء نسخة من المشروع',
      'projects.deletedToast': 'تم حذف المشروع',
      'projects.confirmDeleteTitle': 'حذف المشروع',
      'projects.confirmDeleteMsg': 'هل تريد حذف المشروع "{name}" نهائياً مع كافة شرائحه وشروحاته؟',
      'projects.readyLessonsBtn': 'مناهج تفاعلية جاهزة',
      'projects.featuredLessons': 'مناهج تفاعلية جاهزة',
      'projects.myProjects': 'مشاريعي المحفوظة',
      'projects.interactiveBadge': 'مشروع تفاعلي',
      'projects.openLessonBtn': 'فتح الدرس التفاعلي',
      'lessons.harakatTitle': 'الحروف والحركات',
      'lessons.madoudTitle': 'المدود',
      'lessons.sukoonTitle': 'السكون والقلقلة واللام القمرية',
      'lessons.shaddahTitle': 'الشدّة والغنّة ومدّ العوض',
      'lessons.tanweenTitle': 'التنوين والنون الساكنة',
      'lessons.hamzahLamTitle': 'همزة الوصل والقطع واللام',
      'projects.lessonMeta': '{sections} أقسام · {cards} بطاقة',
      'projects.lessonTags': 'شرائح · تكبير · سبورة · اختبار · صوت',
      'projects.deckMeta': '{slides} شريحة تفاعلية',
      'projects.deckTags': 'شرائح تفاعلية · سبورة · عدسة · اختبارات · صوت',
      'tooltip.settings': 'إعدادات العرض والواجهة',
      'settings.title': 'إعدادات العرض والواجهة',
      'settings.scaleLabel': 'مقياس أشرطة الواجهة (UI Scale)',
      'settings.scaleCompact': 'مكثف',
      'settings.scaleTablet': 'تابلت (تلقائي)',
      'settings.scaleStandard': 'قياسي',
      'settings.scaleLarge': 'موسّع',
      'settings.appearanceLabel': 'المظهر',
      'settings.darkTheme': 'داكن',
      'settings.lightTheme': 'فاتح',
      'settings.languageLabel': 'اللغة',
      'settings.quickActionsLabel': 'إجراءات سريعة',
      'settings.updatesLabel': 'التحديثات والإصدار',
      'update.available': 'يتوفر تحديث جديد لتطبيق HoodBoard',
      'update.availableVersion': 'يتوفر تحديث جديد (الإصدار {version})',
      'update.homeBadge': 'تحديث جديد متاح — اضغط للتحديث الآن',
      'update.action': 'تحديث الآن',
      'update.applying': 'جاري التحديث...',
      'update.dismiss': 'لاحقاً',
      'update.checkBtn': 'التحقق من التحديثات',
      'update.checking': 'جاري التحقق...',
      'update.upToDate': 'أنت تستخدم أحدث إصدار (v{version})',
      'update.offline': 'لا يوجد اتصال بالإنترنت للتحقق من التحديثات',
      'update.versionLabel': 'الإصدار الحالي',
      'whiteboard.btn': 'سبورة',
      'whiteboard.openBtn': 'سبورة فارغة',
      'whiteboard.colorHeading': 'لون السبورة (أبيض / أسود / ألوان)',
      'whiteboard.templatesHeading': 'إضافة صفحة جديدة',
      'whiteboard.templateWhite': 'سبورة بيضاء سادة',
      'whiteboard.templateBlackQuick': 'سبورة سوداء سادة',
      'whiteboard.templateRuled': 'صفحة مسطّرة للكتابة',
      'whiteboard.templateGrid': 'شبكة مربعات هندسية',
      'whiteboard.templateDots': 'سبورة منقّطة',
      'whiteboard.templateDark': 'سبورة داكنة',
      'whiteboard.customColor': 'لون مخصص للسبورة',
      'whiteboard.addedToast': 'تمت إضافة صفحة سبورة فارغة — جاهزة للكتابة',
      'whiteboard.colorChangedToast': 'تم تغيير لون السبورة مع الحفاظ على رسوماتك',
      'tooltip.whiteboard': 'إضافة سبورة فارغة باللون المختار',
      'tooltip.whiteboardTemplates': 'اختيار لون السبورة (أبيض / أسود / ألوان) أو نوع التخطيط',
      'tooltip.boardColor': 'تغيير لون خلفية السبورة الحالية',
      'nav.pressBackAgainToExit': 'اضغط رجوع مرة أخرى للخروج من HoodBoard'
    },
    en: {
      'app.brand': 'HoodBoard',
      'app.documentTitle': 'HoodBoard',
      'splash.loading': 'Preparing Studio...',
      'save.saved': 'Saved',
      'save.saving': 'Saving...',
      'save.error': 'Save Error',
      'view.focus': 'Focus',
      'view.board': 'Board',
      'export.menu': 'Export',
      'export.png': 'Current Slide (PNG)',
      'export.pdf': 'Full Presentation (PDF)',
      'export.json': 'Export Workspace (.json)',
      'export.importJson': 'Import Workspace (.json)',
      'export.preparing': 'Preparing presentation export...',
      'export.renderingSlide': 'Rendering slide {current} of {total}...',
      'export.successPng': 'Slide exported as high-DPI PNG',
      'export.successPdf': 'Full presentation exported as PDF',
      'export.successJson': 'Workspace JSON exported',
      'export.error': 'Export failed',
      'filmstrip.title': 'Slides',
      'filmstrip.moveUp': 'Move Up',
      'filmstrip.moveDown': 'Move Down',
      'filmstrip.delete': 'Delete Slide',
      'empty.title': 'HoodBoard Executive Studio',
      'empty.subtitle': 'Drag and drop images or screenshots here to build an interactive presentation with time-travel annotations.',
      'empty.uploadBtn': 'Upload Images or PDF',
      'empty.demoBtn': 'Load Executive Demo Deck',
      'empty.formats': 'Supports PDF · PNG · JPG · WebP · SVG in full resolution without cropping',
      'stage.fit': 'Fit',
      'subbar.stroke': 'Stroke',
      'subbar.fill': 'Translucent Fill',
      'subbar.redactBlur': 'Blur',
      'subbar.redactSolid': 'Solid',
      'subbar.spotlightRect': 'Rectangle',
      'subbar.spotlightCircle': 'Circle',
      'subbar.spotlightClose': 'Close',
      'subbar.textBackdrop': 'Backdrop',
      'subbar.deleteSelected': 'Delete',
      'subbar.reopen': 'Style',
      'tooltip.hideSubbar': 'Hide Style Bar',
      'tooltip.showSubbar': 'Show Style Bar',
      'drop.overlayText': 'Drop images or PDF files to add to presentation',
      'inspector.title': 'Annotation Steps',
      'inspector.empty': 'No annotations on this slide yet. Pick a tool from the dock below to start.',
      'inspector.showStep': 'Show Step',
      'inspector.hideStep': 'Hide Step',
      'inspector.deleteStep': 'Delete Step',
      'inspector.moveUp': 'Move Up',
      'inspector.moveDown': 'Move Down',
      'zen.exit': 'Exit Zen',
      'zen.showControls': 'Controls',
      'lightbox.title': 'Boardroom Lightbox',
      'lightbox.add': 'Add Images',
      'lightbox.portrait': 'Portrait',
      'lightbox.landscape': 'Landscape',
      'snapshots.title': 'Workspace Snapshots',
      'snapshots.placeholder': 'Snapshot name (e.g. Boardroom Review)',
      'snapshots.saveBtn': 'Save Snapshot',
      'snapshots.load': 'Restore',
      'snapshots.rename': 'Rename',
      'snapshots.delete': 'Delete',
      'snapshots.empty': 'No saved snapshots yet.',
      'snapshots.meta': '{slides} slides · {steps} steps',
      'snapshots.savedToast': 'Snapshot saved',
      'snapshots.loadedToast': 'Snapshot restored',
      'snapshots.deletedToast': 'Snapshot deleted',
      'snapshots.renamedToast': 'Snapshot renamed',
      'board.editSlide': 'Edit Slide',
      'confirm.ok': 'Confirm',
      'confirm.cancel': 'Cancel',
      'confirm.resetSlideTitle': 'Reset Slide Annotations',
      'confirm.resetSlideMsg': 'Clear all annotations on the active slide? You can still undo this action.',
      'confirm.resetAllTitle': 'Reset All Slides',
      'confirm.resetAllMsg': 'Clear annotations across every slide in the deck? Original slide images will be preserved.',
      'confirm.deleteSlideTitle': 'Delete Slide',
      'confirm.deleteSlideMsg': 'This slide contains annotations. Are you sure you want to delete it?',
      'confirm.deleteSnapshotTitle': 'Delete Snapshot',
      'confirm.deleteSnapshotMsg': 'Permanently delete this snapshot?',
      'confirm.importTitle': 'Import Workspace',
      'confirm.importMsg': 'This will replace your current workspace with the imported file. Continue?',
      'tool.select': 'Select & Move (V)',
      'tool.laser': 'Laser Pointer (L)',
      'tool.spotlight': 'Spotlight Curtain (S)',
      'tool.pen': 'Freehand Pen (P)',
      'tool.highlighter': 'Highlighter (H)',
      'tool.dashed': 'Dashed Stroke (D)',
      'tool.rect': 'Rectangle (R)',
      'tool.ellipse': 'Ellipse (O)',
      'tool.line': 'Line (N)',
      'tool.arrow': 'Arrow (A)',
      'tool.pin': 'Numbered Pin (M)',
      'tool.redact': 'Redact Sensitive Area (X)',
      'tool.text': 'Text Annotation (T)',
      'tool.eraser': 'Object Eraser (E)',
      'step.pen': 'Freehand Stroke',
      'step.highlighter': 'Highlight',
      'step.dashed': 'Dashed Stroke',
      'step.rect': 'Rectangle',
      'step.ellipse': 'Ellipse',
      'step.line': 'Line',
      'step.arrow': 'Arrow',
      'step.pin': 'Pin #{num}',
      'step.redact': 'Redaction',
      'step.text': 'Text Note',
      'tooltip.toggleFilmstrip': 'Toggle Slides Filmstrip',
      'tooltip.toggleInspector': 'Toggle Steps Inspector',
      'tooltip.viewFocus': 'Focus Studio Mode',
      'tooltip.viewBoard': 'Continuous Board Mode',
      'tooltip.lightbox': 'Boardroom Lightbox Grid',
      'tooltip.snapshots': 'Snapshots Manager',
      'tooltip.undo': 'Undo (Ctrl+Z)',
      'tooltip.redo': 'Redo (Ctrl+Y)',
      'tooltip.resetSlide': 'Reset Active Slide',
      'tooltip.resetAll': 'Reset All Slides',
      'tooltip.exportMenu': 'Export & Import',
      'tooltip.zenMode': 'Zen Theater Mode',
      'tooltip.themeToggle': 'Toggle Dark / Light Theme',
      'tooltip.language': 'Switch Interface Language (Arabic / English)',
      'tooltip.addSlides': 'Add Slide Images',
      'tooltip.prevSlide': 'Previous Slide',
      'tooltip.nextSlide': 'Next Slide',
      'tooltip.zoomOut': 'Zoom Out',
      'tooltip.zoomIn': 'Zoom In',
      'tooltip.zoomFit': 'Fit to Screen',
      'tooltip.replayPlay': 'Play Step Replay',
      'tooltip.replayPause': 'Pause Replay',
      'tooltip.replayPrev': 'Previous Step',
      'tooltip.replayNext': 'Next Step',
      'tooltip.replaySpeed': 'Cycle Replay Speed',
      'tooltip.customColor': 'Custom Color',
      'tooltip.bold': 'Bold',
      'tooltip.italic': 'Italic',
      'tooltip.alignRight': 'Align Right',
      'tooltip.alignCenter': 'Align Center',
      'tooltip.alignLeft': 'Align Left',
      'tooltip.deleteSelected': 'Delete Selected Object',
      'toast.slidesAdded': 'Added {count} slide(s)',
      'toast.demoLoaded': 'Executive demo deck loaded',
      'toast.slideReset': 'Active slide annotations cleared',
      'toast.allReset': 'All slide annotations cleared',
      'toast.importSuccess': 'Workspace imported successfully',
      'toast.importError': 'Invalid workspace JSON file',
      'toast.nothingToUndo': 'Nothing to undo',
      'toast.nothingToRedo': 'Nothing to redo',
      'toast.noSlides': 'Add at least one slide first',
      // Unified underscore aliases for cross-module calls
      'tool_pen': 'Freehand Pen',
      'tool_highlighter': 'Highlighter',
      'tool_dashed': 'Dashed Stroke',
      'tool_rect': 'Rectangle',
      'tool_ellipse': 'Ellipse',
      'tool_line': 'Line',
      'tool_arrow': 'Arrow',
      'tool_pin': 'Numbered Pin',
      'tool_redact': 'Redaction',
      'tool_text': 'Text Note',
      'toast_image_error': 'Failed to load slide image',
      'step_move_up': 'Move Up',
      'step_move_down': 'Move Down',
      'step_toggle_visibility': 'Show / Hide',
      'step_delete': 'Delete Step',
      'toast_no_steps': 'No visible annotations to replay on this slide',
      'board_steps_count': '{count} steps',
      'board_edit_slide': 'Edit Slide',
      'lightbox_empty': 'No slides yet. Add images to get started.',
      'orient_portrait': 'Portrait',
      'orient_landscape': 'Landscape',
      'delete_slide': 'Delete Slide',
      'snapshots_empty': 'No saved snapshots yet.',
      'toast_snapshot_renamed': 'Snapshot renamed',
      'snapshot_load': 'Restore',
      'toast_snapshot_loaded': 'Snapshot restored successfully',
      'snapshot_rename': 'Rename',
      'snapshot_delete': 'Delete',
      'confirm_delete_snapshot_title': 'Delete Snapshot',
      'confirm_delete_snapshot_msg': 'Permanently delete this snapshot?',
      'btn_delete': 'Delete',
      'toast_snapshot_deleted': 'Snapshot deleted',
      'confirm_reset_slide_title': 'Reset Slide Annotations',
      'confirm_reset_slide_msg': 'Clear all annotations on the active slide? You can still undo this action.',
      'btn_reset': 'Reset Slide',
      'toast_slide_reset': 'Active slide annotations cleared',
      'confirm_reset_all_title': 'Reset All Slides',
      'confirm_reset_all_msg': 'Clear annotations across every slide? Original slide images will be preserved.',
      'btn_reset_all': 'Reset All',
      'toast_all_reset': 'All slide annotations cleared',
      'toast_import_error': 'Invalid workspace JSON file',
      'toast_demo_loaded': 'Executive demo deck loaded',
      'toast_snapshot_saved': 'Snapshot saved',
      'toast_no_valid_images': 'Please select valid image files',
      'toast_image_load_error': 'Failed to load selected images',
      'toast_images_added': 'Added {count} slide(s)',
      'confirm_delete_slide_title': 'Delete Slide',
      'confirm_delete_slide_msg': 'This slide has {count} annotation step(s). Delete it?',
      'slide_move_prev': 'Move Up',
      'slide_move_next': 'Move Down',
      'toast_no_slides_export': 'No slides to export',
      'toast_export_error': 'Export failed',
      'export_rendering_png': 'Rendering High-DPI PNG...',
      'export_complete': 'Export complete!',
      'toast_png_exported': 'Slide exported as High-DPI PNG',
      'toast_jspdf_missing': 'jsPDF library is unavailable',
      'export_pdf_progress': 'Rendering slide {current} of {total}...',
      'toast_pdf_exported': 'Full presentation PDF exported',
      // Executive studio toolbar, popovers, stamps & presets
      'tool.hand': 'Hand / Pan (Space)',
      'tool.marker': 'Bold Marker (B)',
      'tool.shapes': 'Shapes & Lines',
      'tool.stamp': 'Executive Stamps',
      'tool.triangle': 'Triangle',
      'tool.diamond': 'Diamond',
      'tool.doubleArrow': 'Double Arrow',
      'tool_marker': 'Bold Marker',
      'tool_triangle': 'Triangle',
      'tool_diamond': 'Diamond',
      'tool_doubleArrow': 'Double Arrow',
      'tool_stamp': 'Executive Stamp',
      'step.marker': 'Bold Marker',
      'step.triangle': 'Triangle',
      'step.diamond': 'Diamond',
      'step.doubleArrow': 'Double Arrow',
      'step.stamp': 'Executive Stamp',
      'popover.shapes': 'Shapes & Connectors',
      'popover.stamps': 'Executive Stamps',
      'popover.colors': 'Color Studio',
      'colors.accents': 'Signature Accents',
      'colors.neutrals': 'Architectural Neutrals',
      'colors.pastels': 'Soft Highlights',
      'colors.recent': 'Recent Colors',
      'colors.custom': 'Custom Color',
      'colors.opacity': 'Opacity',
      'stamp.check': 'Approved',
      'stamp.cross': 'Rejected',
      'stamp.star': 'Priority',
      'stamp.alert': 'Attention',
      'subbar.presetSave': 'Save Preset',
      'subbar.fillNone': 'None',
      'subbar.fillTranslucent': 'Translucent',
      'subbar.fillSolid': 'Solid',
      'subbar.strokeSolid': 'Solid',
      'subbar.strokeDashed': 'Dashed',
      'subbar.strokeDotted': 'Dotted',
      'subbar.redactPixelate': 'Pixelate',
      'subbar.duplicate': 'Duplicate',
      'subbar.bringFront': 'Bring Forward',
      'subbar.sendBack': 'Send Backward',
      'tooltip.underline': 'Underline',
      'tooltip.fontDec': 'Decrease Font Size',
      'tooltip.fontInc': 'Increase Font Size',
      'tooltip.colorStudio': 'Color Studio & Opacity',
      'tooltip.duplicate': 'Duplicate Selected',
      'tooltip.bringFront': 'Bring Forward',
      'tooltip.sendBack': 'Send Backward',
      'tooltip.savePreset': 'Save current style to active preset',
      'tooltip.fullscreen': 'Toggle Fullscreen (F)',
      'tooltip.zenHideHud': 'Hide All Controls (U)',
      'tooltip.zenShowHud': 'Show Controls (U)',
      'tooltip.zenToggleTools': 'Show / Hide Side Tool Rail',
      'tooltip.installApp': 'Install App to Home Screen',
      'install.title': 'Install HoodBoard App',
      'install.btnLabel': 'Install App',
      'install.homeBannerBtn': 'Install HoodBoard as an App',
      'install.subtitle': 'Add to your tablet Home Screen for a full-screen, standalone native app experience.',
      'install.nativeBtn': 'Install App Now',
      'install.iosHeading': 'How to install on iPad / Safari:',
      'install.iosStep1': 'Tap the Share icon in the Safari toolbar.',
      'install.iosStep2': 'Tap "Add to Home Screen", then tap "Add".',
      'install.genericHeading': 'How to install on Tablet or Desktop:',
      'install.genericStep1': 'Open the browser menu (⋮) or click the Install icon in the address bar.',
      'install.genericStep2': 'Select "Install App" or "Add to Home Screen".',
      'install.installedToast': 'HoodBoard installed as an app!',
      'toast.presetSaved': 'Pen preset saved',
      'toast.duplicated': 'Object duplicated',
      'pdf_importing_progress': 'Importing PDF page {current} of {total}...',
      'toast_pdf_imported': 'Imported {count} page(s) from PDF',
      'toast_pdf_import_error': 'Failed to import PDF file',
      'tooltip.projects': 'Projects Library & Switcher',
      'projects.title': 'My Projects',
      'projects.untitled': 'Untitled Project',
      'projects.newBtn': 'New Project',
      'projects.openLibrary': 'Saved Projects',
      'projects.searchPlaceholder': 'Search projects...',
      'projects.activeBadge': 'Active',
      'projects.openBtn': 'Open',
      'projects.rename': 'Rename',
      'projects.duplicate': 'Duplicate',
      'projects.delete': 'Delete',
      'projects.empty': 'No saved projects yet. Create a new project or upload slides to begin.',
      'projects.noMatches': 'No projects match your search.',
      'projects.meta': '{slides} slides · {steps} steps',
      'projects.createdToast': 'New project created',
      'projects.openedToast': 'Opened project "{name}"',
      'projects.renamedToast': 'Project renamed',
      'projects.duplicatedToast': 'Project duplicated',
      'projects.deletedToast': 'Project deleted',
      'projects.confirmDeleteTitle': 'Delete Project',
      'projects.confirmDeleteMsg': 'Permanently delete "{name}" along with all its slides and annotations?',
      'projects.readyLessonsBtn': 'Interactive Lessons',
      'projects.featuredLessons': 'Ready-Made Interactive Lessons',
      'projects.myProjects': 'My Saved Projects',
      'projects.interactiveBadge': 'Interactive',
      'projects.openLessonBtn': 'Open Interactive Lesson',
      'lessons.harakatTitle': 'Letters & Harakat',
      'lessons.madoudTitle': 'Arabic Madd',
      'lessons.sukoonTitle': 'Sukoon, Qalqalah & Lunar Lam',
      'lessons.shaddahTitle': 'Shaddah, Ghunnah & Madd Al-Iwad',
      'lessons.tanweenTitle': 'Tanween & Noon Sakinah',
      'lessons.hamzahLamTitle': 'Hamzat Wasl & Qat · Solar & Lunar Lam',
      'projects.lessonMeta': '{sections} sections · {cards} cards',
      'projects.lessonTags': 'Slides · Zoom · Board · Quiz · Audio',
      'projects.deckMeta': '{slides} interactive slides',
      'projects.deckTags': 'Interactive Slides · Board · Spotlight · Quizzes · Audio',
      'tooltip.settings': 'Display & Studio Settings',
      'settings.title': 'Display & Studio Settings',
      'settings.scaleLabel': 'Toolbar & HUD Scale',
      'settings.scaleCompact': 'Compact',
      'settings.scaleTablet': 'Tablet (Auto)',
      'settings.scaleStandard': 'Standard',
      'settings.scaleLarge': 'Large',
      'settings.appearanceLabel': 'Appearance',
      'settings.darkTheme': 'Dark',
      'settings.lightTheme': 'Light',
      'settings.languageLabel': 'Language',
      'settings.quickActionsLabel': 'Quick Actions',
      'settings.updatesLabel': 'Updates & Version',
      'update.available': 'A new update for HoodBoard is ready',
      'update.availableVersion': 'Update ready (v{version})',
      'update.homeBadge': 'New update available — Tap to update now',
      'update.action': 'Update Now',
      'update.applying': 'Updating...',
      'update.dismiss': 'Later',
      'update.checkBtn': 'Check for Updates',
      'update.checking': 'Checking...',
      'update.upToDate': 'You are on the latest version (v{version})',
      'update.offline': 'No internet connection to check for updates',
      'update.versionLabel': 'Current Version',
      'whiteboard.btn': 'Board',
      'whiteboard.openBtn': 'Blank Board',
      'whiteboard.colorHeading': 'Board Color (White / Black / Custom)',
      'whiteboard.templatesHeading': 'Add New Blank Page',
      'whiteboard.templateWhite': 'Solid White Board',
      'whiteboard.templateBlackQuick': 'Solid Black Board',
      'whiteboard.templateRuled': 'Ruled Writing Paper',
      'whiteboard.templateGrid': 'Architectural Grid',
      'whiteboard.templateDots': 'Dotted Board',
      'whiteboard.templateDark': 'Dark Board',
      'whiteboard.customColor': 'Custom Board Color',
      'whiteboard.addedToast': 'Blank board added — ready to draw',
      'whiteboard.colorChangedToast': 'Board color updated — annotations preserved',
      'tooltip.whiteboard': 'Insert a blank board in the active color',
      'tooltip.whiteboardTemplates': 'Choose board color (White / Black / Custom) or paper style',
      'tooltip.boardColor': 'Change current board background color',
      'nav.pressBackAgainToExit': 'Press Back again to exit HoodBoard'
    }
  };

  function t(key, vars) {
    const lang = HB.state.lang === 'en' ? 'en' : 'ar';
    let str = (DICT[lang] && DICT[lang][key]) || (DICT.en && DICT.en[key]) || key;
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function (k) {
        str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return str;
  }

  function applyLanguage(lang) {
    const nextLang = lang === 'en' ? 'en' : 'ar';
    HB.state.lang = nextLang;
    const dir = nextLang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dir = dir;
    document.documentElement.lang = nextLang;
    document.title = t('app.documentTitle');

    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });

    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', t(key));
    });

    document.querySelectorAll('[data-tooltip-key]').forEach(function (el) {
      const key = el.getAttribute('data-tooltip-key');
      if (key) {
        const label = t(key);
        el.setAttribute('data-tooltip', label);
        el.setAttribute('aria-label', label);
      }
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });

    const btnAr = document.getElementById('btn-lang-ar');
    const btnEn = document.getElementById('btn-lang-en');
    if (btnAr) {
      btnAr.classList.toggle('active', nextLang === 'ar');
      btnAr.setAttribute('aria-pressed', String(nextLang === 'ar'));
    }
    if (btnEn) {
      btnEn.classList.toggle('active', nextLang === 'en');
      btnEn.setAttribute('aria-pressed', String(nextLang === 'en'));
    }

    setSaveStatus(HB.state.saveStatus || 'saved');
    HB.bus.emit('lang:changed', { lang: nextLang, dir: dir });
  }

  // --------------------------------------------------------------------------
  // UI Helpers (HB.ui)
  // --------------------------------------------------------------------------
  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function setSaveStatus(status) {
    const valid = status === 'saving' || status === 'error' ? status : 'saved';
    HB.state.saveStatus = valid;
    const indicator = document.getElementById('save-indicator');
    const textEl = document.getElementById('save-status-text');
    if (indicator) {
      indicator.dataset.status = valid;
      indicator.classList.remove('is-saved', 'is-saving', 'is-error');
      indicator.classList.add('is-' + valid);
    }
    if (textEl) {
      textEl.textContent = t('save.' + valid);
    }
  }

  function applyTheme(theme) {
    const nextTheme = theme === 'light' ? 'light' : 'dark';
    HB.state.theme = nextTheme;
    document.documentElement.dataset.theme = nextTheme;

    const btn = document.getElementById('btn-theme-toggle');
    if (btn) {
      btn.innerHTML = '<i data-lucide="' + (nextTheme === 'dark' ? 'sun' : 'moon') + '"></i>';
      refreshIcons();
    }
    HB.bus.emit('theme:changed', { theme: nextTheme });
  }

  const TOAST_ICONS = {
    info: 'info',
    success: 'check-circle-2',
    warning: 'alert-triangle',
    error: 'x-circle'
  };

  function toast(message, type) {
    const kind = TOAST_ICONS[type] ? type : 'info';
    const container = document.getElementById('toast-container');
    if (!container) return;

    const el = document.createElement('div');
    el.className = 'hb-toast toast-' + kind;
    el.setAttribute('role', 'status');

    const iconWrap = document.createElement('span');
    iconWrap.className = 'toast-icon';
    iconWrap.innerHTML = '<i data-lucide="' + TOAST_ICONS[kind] + '"></i>';

    const msgEl = document.createElement('span');
    msgEl.className = 'toast-msg';
    msgEl.textContent = String(message || '');

    const closeBtn = document.createElement('button');
    closeBtn.className = 'toast-close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML = '<i data-lucide="x"></i>';

    el.appendChild(iconWrap);
    el.appendChild(msgEl);
    el.appendChild(closeBtn);
    container.appendChild(el);
    refreshIcons();

    let closed = false;
    function dismiss() {
      if (closed) return;
      closed = true;
      el.classList.add('leaving');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 220);
    }

    closeBtn.addEventListener('click', dismiss);
    setTimeout(dismiss, 3400);
  }

  let activeConfirmCleanup = null;

  function confirm(opts) {
    const options = opts || {};
    if (typeof activeConfirmCleanup === 'function') {
      activeConfirmCleanup(false);
    }

    const modal = document.getElementById('modal-confirm');
    const titleEl = document.getElementById('confirm-title');
    const msgEl = document.getElementById('confirm-message');
    const okBtn = document.getElementById('btn-confirm-ok');
    const cancelBtn = document.getElementById('btn-confirm-cancel');
    const closeBtn = document.getElementById('btn-confirm-close');

    if (!modal || !okBtn || !cancelBtn) {
      return Promise.resolve(false);
    }

    if (titleEl) titleEl.textContent = options.title || t('confirm.ok');
    if (msgEl) msgEl.textContent = options.message || '';
    okBtn.textContent = options.confirmText || t('confirm.ok');
    cancelBtn.textContent = options.cancelText || t('confirm.cancel');

    okBtn.classList.toggle('btn-danger', Boolean(options.danger));
    okBtn.classList.toggle('hb-btn-primary', !options.danger);

    modal.classList.remove('hidden');

    return new Promise(function (resolve) {
      function finish(result) {
        modal.classList.add('hidden');
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        if (closeBtn) closeBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKeyDown);
        activeConfirmCleanup = null;
        resolve(result);
      }

      function onOk() { finish(true); }
      function onCancel() { finish(false); }
      function onBackdrop(e) { if (e.target === modal) finish(false); }
      function onKeyDown(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          finish(false);
        }
      }

      activeConfirmCleanup = finish;
      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      if (closeBtn) closeBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKeyDown);
      okBtn.focus();
    });
  }

  // --------------------------------------------------------------------------
  // High-Resolution Programmatic Demo Deck (3 Mixed-Orientation Slides)
  // --------------------------------------------------------------------------
  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function renderLandscapeDashboardSlide() {
    const w = 1600;
    const h = 960;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Deep obsidian background
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#0D1017');
    bgGrad.addColorStop(1, '#141925');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle architectural grid
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Header pill & title
    drawRoundedRect(ctx, 64, 52, 260, 32, 16);
    ctx.fillStyle = 'rgba(212,175,55,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212,175,55,0.45)';
    ctx.stroke();

    ctx.fillStyle = '#D4AF37';
    ctx.font = '700 13px Inter, sans-serif';
    ctx.fillText('BOARDROOM BRIEF · Q4 TELEMETRY', 84, 73);

    ctx.fillStyle = '#F3F4F6';
    ctx.font = '700 38px Inter, sans-serif';
    ctx.fillText('Enterprise Platform & Revenue Architecture', 64, 134);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = '400 18px Inter, sans-serif';
    ctx.fillText('Consolidated system throughput, net retention, and regional edge topology', 64, 168);

    // 4 KPI Cards
    const kpis = [
      { label: 'ANNUAL RECURRING REV', val: '$48.2M', delta: '+24.6% YoY', accent: '#D4AF37' },
      { label: 'GROSS PLATFORM MARGIN', val: '78.4%', delta: '+3.1 pts', accent: '#3B82F6' },
      { label: 'P99 EDGE LATENCY', val: '18 ms', delta: '-42% vs Q3', accent: '#10B981' },
      { label: 'ENTERPRISE NPS SCORE', val: '72', delta: 'Top Decile', accent: '#F59E0B' }
    ];
    kpis.forEach(function (kpi, idx) {
      const cardX = 64 + idx * 372;
      const cardY = 208;
      drawRoundedRect(ctx, cardX, cardY, 352, 146, 14);
      ctx.fillStyle = 'rgba(22, 27, 38, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();

      ctx.fillStyle = kpi.accent;
      ctx.fillRect(cardX + 24, cardY + 24, 36, 4);

      ctx.fillStyle = '#9CA3AF';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillText(kpi.label, cardX + 24, cardY + 52);

      ctx.fillStyle = '#F9FAFB';
      ctx.font = '700 40px Inter, sans-serif';
      ctx.fillText(kpi.val, cardX + 24, cardY + 102);

      ctx.fillStyle = kpi.accent;
      ctx.font = '600 14px Inter, sans-serif';
      ctx.fillText(kpi.delta, cardX + 24, cardY + 128);
    });

    // Left Chart Card: Revenue Trajectory
    drawRoundedRect(ctx, 64, 388, 920, 504, 16);
    ctx.fillStyle = 'rgba(20, 24, 34, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.stroke();

    ctx.fillStyle = '#F3F4F6';
    ctx.font = '700 20px Inter, sans-serif';
    ctx.fillText('Quarterly Revenue & Capacity Utilization', 96, 434);
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '400 14px Inter, sans-serif';
    ctx.fillText('Actuals (Gold) vs Forecast Baseline (Cobalt)', 96, 460);

    // Chart Gridlines & Bars/Line
    const chartX = 112;
    const chartY = 500;
    const chartW = 824;
    const chartH = 310;
    for (let i = 0; i <= 4; i++) {
      const gy = chartY + (chartH / 4) * i;
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.moveTo(chartX, gy); ctx.lineTo(chartX + chartW, gy); ctx.stroke();
    }

    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const actuals = [0.36, 0.42, 0.45, 0.51, 0.56, 0.62, 0.65, 0.71, 0.77, 0.83, 0.89, 0.95];
    const baseline = [0.34, 0.37, 0.40, 0.44, 0.48, 0.53, 0.57, 0.62, 0.66, 0.71, 0.75, 0.80];

    // Baseline bars
    months.forEach(function (m, i) {
      const bx = chartX + i * (chartW / 12) + 14;
      const bw = 36;
      const bh = baseline[i] * chartH;
      drawRoundedRect(ctx, bx, chartY + chartH - bh, bw, bh, 6);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.28)';
      ctx.fill();
      ctx.fillStyle = '#6B7280';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillText(m, bx + 4, chartY + chartH + 28);
    });

    // Gold smooth polyline
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    actuals.forEach(function (v, i) {
      const px = chartX + i * (chartW / 12) + 32;
      const py = chartY + chartH - v * chartH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    actuals.forEach(function (v, i) {
      const px = chartX + i * (chartW / 12) + 32;
      const py = chartY + chartH - v * chartH;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#0D1017';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#D4AF37';
      ctx.stroke();
    });

    // Right Card: Architectural System Topology
    drawRoundedRect(ctx, 1016, 388, 520, 504, 16);
    ctx.fillStyle = 'rgba(20, 24, 34, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#F3F4F6';
    ctx.font = '700 20px Inter, sans-serif';
    ctx.fillText('Core Service Topology', 1048, 434);
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '400 14px Inter, sans-serif';
    ctx.fillText('Active-Active Multi-Region Failover', 1048, 460);

    const nodes = [
      { y: 504, title: '01 · Global Edge Gateway', sub: 'TLS 1.3 · WAF · 42 PoPs', badge: '99.99%', color: '#3B82F6' },
      { y: 632, title: '02 · Orchestration Mesh', sub: 'Zero-Trust Policy Engine', badge: '12 ms', color: '#D4AF37' },
      { y: 760, title: '03 · Distributed Ledger Core', sub: 'Synchronous Quorum Replication', badge: 'LOCKED', color: '#10B981' }
    ];
    nodes.forEach(function (node, idx) {
      drawRoundedRect(ctx, 1048, node.y, 456, 92, 12);
      ctx.fillStyle = 'rgba(13, 16, 23, 0.9)';
      ctx.fill();
      ctx.strokeStyle = node.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#F3F4F6';
      ctx.font = '700 16px Inter, sans-serif';
      ctx.fillText(node.title, 1072, node.y + 38);

      ctx.fillStyle = '#9CA3AF';
      ctx.font = '400 13px Inter, sans-serif';
      ctx.fillText(node.sub, 1072, node.y + 66);

      drawRoundedRect(ctx, 1404, node.y + 28, 78, 32, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.fillStyle = node.color;
      ctx.font = '700 12px Inter, sans-serif';
      ctx.fillText(node.badge, 1418, node.y + 49);

      if (idx < nodes.length - 1) {
        ctx.strokeStyle = 'rgba(212,175,55,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(1276, node.y + 92);
        ctx.lineTo(1276, node.y + 128);
        ctx.stroke();
      }
    });

    return canvas.toDataURL('image/png');
  }

  function renderPortraitEditorialSlide() {
    const w = 1080;
    const h = 1520;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Warm Architectural Paper background
    ctx.fillStyle = '#F6F4EE';
    ctx.fillRect(0, 0, w, h);

    // Outer frame border
    ctx.strokeStyle = 'rgba(17, 24, 39, 0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, w - 72, h - 72);

    // Top metadata bar
    ctx.fillStyle = '#B8922A';
    ctx.font = '700 14px Inter, sans-serif';
    ctx.fillText('ARCHITECTURAL DESIGN BRIEF · PORTRAIT SPEC 02', 76, 94);

    ctx.fillStyle = '#6B7280';
    ctx.font = '600 14px Inter, sans-serif';
    ctx.fillText('1080 × 1520 PX', 880, 94);

    ctx.strokeStyle = 'rgba(17, 24, 39, 0.14)';
    ctx.beginPath(); ctx.moveTo(76, 118); ctx.lineTo(w - 76, 118); ctx.stroke();

    // Editorial Headline
    ctx.fillStyle = '#111827';
    ctx.font = '700 50px Inter, sans-serif';
    ctx.fillText('Mobile Executive Companion', 76, 194);
    ctx.fillText('Visual Hierarchy & Tokens', 76, 256);

    ctx.fillStyle = '#4B5563';
    ctx.font = '400 20px Inter, sans-serif';
    ctx.fillText('Precision layout specification for mixed-orientation boardroom reviews.', 76, 306);

    // Mobile Frame Wireframe Card
    drawRoundedRect(ctx, 76, 356, 460, 740, 32);
    ctx.fillStyle = '#0F131B';
    ctx.fill();
    ctx.strokeStyle = '#B8922A';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inside mobile mockup
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '600 13px Inter, sans-serif';
    ctx.fillText('PORTFOLIO SUMMARY', 114, 418);

    ctx.fillStyle = '#F9FAFB';
    ctx.font = '700 42px Inter, sans-serif';
    ctx.fillText('$12.45M', 114, 472);

    ctx.fillStyle = '#10B981';
    ctx.font = '600 15px Inter, sans-serif';
    ctx.fillText('▲ +14.8% Quarter to Date', 114, 504);

    // Mockup sparkline card
    drawRoundedRect(ctx, 110, 540, 392, 220, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212,175,55,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    const pts = [710, 695, 702, 665, 672, 630, 610, 588];
    pts.forEach(function (py, idx) {
      const px = 140 + idx * 46;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Mockup action rows
    ['Capital Allocation Review', 'Q4 Treasury Liquidity', 'Regional Audit Sign-Off'].forEach(function (item, i) {
      const ry = 796 + i * 86;
      drawRoundedRect(ctx, 110, ry, 392, 68, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.fillStyle = '#E5E7EB';
      ctx.font = '600 15px Inter, sans-serif';
      ctx.fillText(item, 134, ry + 40);
      ctx.fillStyle = '#D4AF37';
      ctx.fillText('→', 466, ry + 40);
    });

    // Right column: Token Specification
    const rx = 584;
    ctx.fillStyle = '#111827';
    ctx.font = '700 22px Inter, sans-serif';
    ctx.fillText('Surface & Accent Tokens', rx, 390);

    const swatches = [
      { name: 'Obsidian Ink', hex: '#0E1015', fg: '#FFFFFF' },
      { name: 'Champagne Gold', hex: '#D4AF37', fg: '#111827' },
      { name: 'Royal Cobalt', hex: '#2563EB', fg: '#FFFFFF' },
      { name: 'Warm Paper', hex: '#F6F5F2', fg: '#111827' }
    ];
    swatches.forEach(function (s, idx) {
      const sy = 420 + idx * 96;
      drawRoundedRect(ctx, rx, sy, 420, 78, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = 'rgba(17,24,39,0.1)';
      ctx.lineWidth = 1;
      ctx.stroke();

      drawRoundedRect(ctx, rx + 14, sy + 14, 50, 50, 8);
      ctx.fillStyle = s.hex;
      ctx.fill();
      ctx.strokeStyle = 'rgba(17,24,39,0.15)';
      ctx.stroke();

      ctx.fillStyle = '#111827';
      ctx.font = '700 16px Inter, sans-serif';
      ctx.fillText(s.name, rx + 82, sy + 36);
      ctx.fillStyle = '#6B7280';
      ctx.font = '500 13px Inter, sans-serif';
      ctx.fillText(s.hex, rx + 82, sy + 58);
    });

    // Typography Scale Box
    drawRoundedRect(ctx, rx, 824, 420, 272, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(17,24,39,0.1)';
    ctx.stroke();

    ctx.fillStyle = '#B8922A';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('TYPE SCALE & BILINGUAL PAIRING', rx + 24, 860);

    ctx.fillStyle = '#111827';
    ctx.font = '700 28px Inter, sans-serif';
    ctx.fillText('Cairo / Inter Bold 28', rx + 24, 912);
    ctx.font = '600 20px Inter, sans-serif';
    ctx.fillText('Section Subhead SemiBold 20', rx + 24, 956);
    ctx.fillStyle = '#4B5563';
    ctx.font = '400 16px Inter, sans-serif';
    ctx.fillText('Editorial body copy at 1.55 line height', rx + 24, 998);
    ctx.fillText('Tabular numerals: 01 · 02 · 03 · 100%', rx + 24, 1034);

    // Bottom Sign-off Bar
    drawRoundedRect(ctx, 76, 1150, w - 152, 286, 16);
    ctx.fillStyle = '#111827';
    ctx.fill();

    ctx.fillStyle = '#D4AF37';
    ctx.font = '700 13px Inter, sans-serif';
    ctx.fillText('EXECUTIVE REVIEW CHECKLIST', 112, 1202);

    const checks = [
      '1. RTL & LTR mirrored layout parity verified across all viewports',
      '2. High-DPI uncropped rendering preserved for portrait assets',
      '3. Sensitive client metrics flagged for blur/solid redaction pass',
      '4. Time-travel step replay validated for boardroom walkthrough'
    ];
    checks.forEach(function (line, i) {
      ctx.fillStyle = '#F3F4F6';
      ctx.font = '500 18px Inter, sans-serif';
      ctx.fillText(line, 112, 1252 + i * 44);
    });

    return canvas.toDataURL('image/png');
  }

  function renderLandscapeRoadmapSlide() {
    const w = 1600;
    const h = 1000;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#10141E';
    ctx.fillRect(0, 0, w, h);

    // Top accent bar
    const barGrad = ctx.createLinearGradient(0, 0, w, 0);
    barGrad.addColorStop(0, '#D4AF37');
    barGrad.addColorStop(0.5, '#3B82F6');
    barGrad.addColorStop(1, '#10B981');
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, 0, w, 6);

    ctx.fillStyle = '#3B82F6';
    ctx.font = '700 13px Inter, sans-serif';
    ctx.fillText('STRATEGIC EXECUTION · FY26 ROADMAP', 64, 68);

    ctx.fillStyle = '#F9FAFB';
    ctx.font = '700 38px Inter, sans-serif';
    ctx.fillText('FY26 Strategic Delivery & Milestone Gates', 64, 118);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = '400 17px Inter, sans-serif';
    ctx.fillText('Cross-functional workstreams, architectural dependencies, and release sign-off gates', 64, 152);

    // Quarter Columns
    const quarters = [
      { title: 'Q1 · FOUNDATION', sub: 'Jan – Mar' },
      { title: 'Q2 · EXPANSION', sub: 'Apr – Jun' },
      { title: 'Q3 · AUTOMATION', sub: 'Jul – Sep' },
      { title: 'Q4 · GLOBAL SCALE', sub: 'Oct – Dec' }
    ];
    const startX = 280;
    const colW = 314;
    quarters.forEach(function (q, i) {
      const qx = startX + i * colW;
      drawRoundedRect(ctx, qx + 8, 192, colW - 16, 620, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#F3F4F6';
      ctx.font = '700 14px Inter, sans-serif';
      ctx.fillText(q.title, qx + 24, 224);
      ctx.fillStyle = '#6B7280';
      ctx.font = '500 12px Inter, sans-serif';
      ctx.fillText(q.sub, qx + 24, 244);
    });

    // Swimlanes
    const lanes = [
      { name: 'Core Platform', color: '#D4AF37', bars: [{ start: 0.05, span: 1.4, label: 'Zero-Trust Kernel v2' }, { start: 1.7, span: 1.3, label: 'Multi-Region Mesh' }] },
      { name: 'Enterprise UX', color: '#3B82F6', bars: [{ start: 0.4, span: 1.2, label: 'Bilingual Studio UI' }, { start: 2.1, span: 1.5, label: 'Boardroom Analytics' }] },
      { name: 'AI Copilots', color: '#10B981', bars: [{ start: 1.0, span: 1.3, label: 'Context Retrieval' }, { start: 2.5, span: 1.35, label: 'Autonomous Audits' }] },
      { name: 'Compliance', color: '#F59E0B', bars: [{ start: 0.2, span: 0.9, label: 'SOC2 Type II' }, { start: 1.8, span: 1.1, label: 'ISO 27001 Recert' }] }
    ];

    lanes.forEach(function (lane, idx) {
      const ly = 286 + idx * 126;
      // Lane label card
      drawRoundedRect(ctx, 64, ly, 198, 92, 10);
      ctx.fillStyle = 'rgba(22, 27, 38, 0.95)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();

      ctx.fillStyle = lane.color;
      ctx.fillRect(64, ly + 22, 4, 48);

      ctx.fillStyle = '#F3F4F6';
      ctx.font = '700 16px Inter, sans-serif';
      ctx.fillText(lane.name, 84, ly + 52);

      // Horizontal track guide
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath(); ctx.moveTo(startX + 16, ly + 46); ctx.lineTo(startX + colW * 4 - 16, ly + 46); ctx.stroke();

      // Bars
      lane.bars.forEach(function (bar) {
        const bx = startX + bar.start * colW;
        const bw = bar.span * colW;
        drawRoundedRect(ctx, bx, ly + 20, bw, 52, 10);
        ctx.fillStyle = 'rgba(17, 22, 34, 0.95)';
        ctx.fill();
        ctx.strokeStyle = lane.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = lane.color;
        ctx.beginPath();
        ctx.arc(bx + 20, ly + 46, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#F3F4F6';
        ctx.font = '600 14px Inter, sans-serif';
        ctx.fillText(bar.label, bx + 36, ly + 51);
      });
    });

    // Bottom Executive Risk & Gate Summary
    drawRoundedRect(ctx, 64, 842, w - 128, 102, 14);
    ctx.fillStyle = 'rgba(22, 27, 38, 0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212,175,55,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const gates = [
      { k: 'GATE 01 · MAR 30', v: 'Architecture Freeze & Security Sign-Off', c: '#D4AF37' },
      { k: 'GATE 02 · JUL 15', v: 'Enterprise Beta & Latency SLA Verified', c: '#3B82F6' },
      { k: 'GATE 03 · NOV 10', v: 'Global GA Rollout & Board Audit', c: '#10B981' }
    ];
    gates.forEach(function (g, i) {
      const gx = 96 + i * 490;
      ctx.fillStyle = g.c;
      ctx.font = '700 12px Inter, sans-serif';
      ctx.fillText(g.k, gx, 882);
      ctx.fillStyle = '#E5E7EB';
      ctx.font = '600 16px Inter, sans-serif';
      ctx.fillText(g.v, gx, 912);
    });

    return canvas.toDataURL('image/png');
  }

  function getDemoSlides() {
    return Promise.resolve([
      {
        id: 'demo-slide-1',
        name: '01-Executive-Architecture.png',
        imageDataUrl: renderLandscapeDashboardSlide(),
        width: 1600,
        height: 960,
        fabricJson: null,
        steps: [],
        pinCounter: 0
      },
      {
        id: 'demo-slide-2',
        name: '02-Portrait-Design-Spec.png',
        imageDataUrl: renderPortraitEditorialSlide(),
        width: 1080,
        height: 1520,
        fabricJson: null,
        steps: [],
        pinCounter: 0
      },
      {
        id: 'demo-slide-3',
        name: '03-Strategic-Roadmap.png',
        imageDataUrl: renderLandscapeRoadmapSlide(),
        width: 1600,
        height: 1000,
        fabricJson: null,
        steps: [],
        pinCounter: 0
      }
    ]);
  }

  HB.i18n = {
    t: t,
    applyLanguage: applyLanguage,
    getDemoSlides: getDemoSlides
  };

  HB.ui = {
    toast: toast,
    confirm: confirm,
    setSaveStatus: setSaveStatus,
    refreshIcons: refreshIcons,
    applyTheme: applyTheme
  };
})(window.HB);
