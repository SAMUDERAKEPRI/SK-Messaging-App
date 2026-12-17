export type UiLanguage = 'id' | 'en';

export const UI_LANGUAGE_STORAGE_KEY = 'smessaging_ui_language_v1';
export const PUBLIC_LANG_STORAGE_KEY_MIRROR = 'smessaging_public_lang_v1';

export function getStoredUiLanguage(): UiLanguage {
  if (typeof window === 'undefined') return 'id';
  try {
    const primary = window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
    if (primary === 'en' || primary === 'id') return primary;
    const secondary = window.localStorage.getItem(PUBLIC_LANG_STORAGE_KEY_MIRROR);
    if (secondary === 'en' || secondary === 'id') return secondary;
    const navLang =
      'navigator' in window && window.navigator
        ? window.navigator.language ||
          (Array.isArray(window.navigator.languages)
            ? window.navigator.languages[0]
            : undefined)
        : undefined;
    if (typeof navLang === 'string' && navLang.trim()) {
      return navLang.toLowerCase().startsWith('id') ? 'id' : 'en';
    }
  } catch {
    // Abaikan jika akses localStorage dibatasi oleh peramban.
  }
  return 'id';
}

export function setStoredUiLanguage(lang: UiLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, lang);
    window.localStorage.setItem(PUBLIC_LANG_STORAGE_KEY_MIRROR, lang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  } catch {
    // Abaikan jika akses localStorage dibatasi oleh peramban.
  }
}

export interface AppTranslations {
  common: {
    appName: string;
    companyName: string;
    close: string;
    cancel: string;
    save: string;
    saving: string;
    delete: string;
    deleting: string;
    back: string;
    retry: string;
    online: string;
    offline: string;
    you: string;
    member: string;
    admin: string;
    group: string;
    privateChat: string;
    searchPlaceholder: string;
    loading: string;
    copied: string;
    copy: string;
    reset: string;
    openChat: string;
    voiceCall: string;
    videoCall: string;
    verifiedMember: string;
    smessagingMember: string;
    smessagingContact: string;
    noResults: string;
    send: string;
  };
  splash: {
    tagline: string;
    ariaLabel: string;
  };
  nav: {
    mainNavLabel: string;
    chats: string;
    contacts: string;
    calls: string;
    updates: string;
    features: string;
  };
  chats: {
    searchPlaceholder: string;
    searchLabel: string;
    clearSearch: string;
    filterLabel: string;
    filterAll: string;
    filterUnread: string;
    filterGroups: string;
    sponsorPillAd: string;
    sponsorPillLabel: string;
    sponsorPillAria: string;
    typing: string;
    typingWithName: (name: string) => string;
    emptySearch: string;
    emptyList: string;
    noMessagesYet: string;
    newChatAria: string;
    newChatTitle: string;
    unreadBadge: (count: number) => string;
  };
  sponsor: {
    adBadge: string;
    partnerPromotion: string;
    title: string;
    description: string;
    verifiedPartner: string;
    infoButton: string;
    infoButtonAria: string;
    modalTitle: string;
    modalSubtitle: string;
    modalBadge: string;
    modalHeadline: string;
    modalBody1: string;
    modalBody2: string;
    modalPublisherLabel: string;
    modalTransparencyTitle: string;
    modalTransparencyBody: string;
    modalOpenPolicy: string;
  };
  admob: {
    adBadge: string;
    sponsoredLabel: string;
    defaultCta: string;
    openAdAria: (label: string) => string;
  };
  contacts: {
    title: string;
    countSubtitle: (count: number) => string;
    syncButton: string;
    syncingButton: string;
    addButton: string;
    searchPlaceholder: string;
    searchLabel: string;
    clearSearch: string;
    dismissNotice: string;
    emptySearch: string;
    emptyList: string;
    emptyHint: string;
    noNumber: string;
    originalNamePrefix: (name: string) => string;
    registeredLabel: string;
    localLabel: string;
    syncModalTitle: string;
    syncModalFound: (count: number) => string;
    syncModalEmpty: string;
    chatActionAria: (name: string) => string;
    editActionAria: (name: string) => string;
    callActionAria: (name: string) => string;
    deleteActionAria: (name: string) => string;
    saveNameTitle: string;
    nameLabel: string;
    namePlaceholder: string;
    nameRequired: string;
    nameSaveFailed: string;
  };
  calls: {
    title: string;
    subtitle: string;
    newCallButton: string;
    subTabListLabel: string;
    tabPhone: string;
    tabSchedule: string;
    tabKeypad: string;
    tabFavorites: string;
    searchPlaceholder: string;
    searchLabel: string;
    clearHistoryButton: string;
    emptyHistory: string;
    emptyHistoryHint: string;
    statusOutgoing: string;
    statusIncoming: string;
    statusMissed: string;
    statusRejected: string;
    typeVideo: string;
    typeAudio: string;
    durationMinutes: (mins: number, secs: number) => string;
    durationSeconds: (secs: number) => string;
    durationSecondsShort: (secs: number) => string;
    scheduleBannerTitle: string;
    scheduleBannerBody: string;
    addScheduleButton: string;
    emptySchedule: string;
    scheduleDue: string;
    scheduleUpcoming: string;
    startCallNow: string;
    deleteScheduleAria: (title: string) => string;
    keypadPlaceholder: string;
    keypadDeleteAria: string;
    keypadNotMatched: (digits: string) => string;
    keypadMatchedBadge: string;
    keypadHint: string;
    keypadVoiceBtn: string;
    keypadVideoBtn: string;
    keypadSaveContactBtn: string;
    favoritesHeader: (count: number) => string;
    manageFavoritesBtn: string;
    emptyFavorites: string;
    emptyFavoritesHint: string;
    removeFavoriteAria: (name: string) => string;
    newCallModalTitle: string;
    noCallableContacts: string;
    addNewContactBtn: string;
    scheduleModalTitle: string;
    scheduleTopicLabel: string;
    scheduleTopicPlaceholder: string;
    schedulePeerLabel: string;
    scheduleEmptyPeers: string;
    scheduleDateTimeLabel: string;
    scheduleTypeLabel: string;
    scheduleVoiceOption: string;
    scheduleVideoOption: string;
    scheduleSaveBtn: string;
    favoritesModalTitle: string;
    voiceCallToAria: (name: string) => string;
    videoCallToAria: (name: string) => string;
    defaultCallTopic: string;
    minDigitsError: string;
    saveContactPromptName: string;
  };
  status: {
    title: string;
    subtitle: string;
    createButton: string;
    myStatusCardLabel: string;
    emptyMyStatus: string;
    statusCountMeta: (count: number, timeLabel: string) => string;
    addAria: string;
    sectionUnseen: string;
    sectionViewed: string;
    emptyFeed: string;
    emptyFeedHint: string;
    privacyFooter: string;
    remainingHours: (hours: number) => string;
    remainingMinutes: (mins: number) => string;
    composerTitle: string;
    modeText: string;
    modePhoto: string;
    modeCamera: string;
    bgColorLabel: string;
    textPlaceholder: string;
    pickFromGallery: string;
    chooseAnotherPhoto: string;
    openCameraBtn: string;
    capturePhotoBtn: string;
    retakePhotoBtn: string;
    captionPlaceholder: string;
    publishTextBtn: string;
    publishPhotoBtn: string;
    publishingBtn: string;
    emptyTextError: string;
    emptyPhotoError: string;
    publishFailedError: string;
    viewerCount: (count: number) => string;
    deleteStatusAria: string;
    prevStatusAria: string;
    nextStatusAria: string;
    replySentNotice: string;
    replyPlaceholder: (name: string) => string;
    sendReplyAria: string;
    cameraUnsupportedError: string;
    cameraPermissionError: string;
    sampleStatus1: string;
    sampleStatus2: string;
    announcementSectionTitle: string;
    announcementOfficialBadge: string;
    announcementTypeWarning: string;
    announcementTypeRelease: string;
  };
  features: {
    title: string;
    subtitle: string;
    settingsShortcutAria: string;
    profileFallbackBio: string;
    profileButton: string;
    broadcastTitle: string;
    broadcastDesc: string;
    qrTitle: string;
    qrDesc: string;
    mediaTitle: string;
    mediaDesc: string;
    settingsTitle: string;
    settingsDesc: string;
    shareTitle: string;
    shareDesc: string;
    shareCopiedToast: string;
    shareInviteText: string;
    shareInviteTitle: string;
    broadcastModal: {
      title: string;
      subtitle: string;
      searchPlaceholder: string;
      selectAll: string;
      clearSelection: string;
      selectedCount: (count: number) => string;
      emptyContacts: string;
      messageLabel: string;
      messagePlaceholder: string;
      sending: string;
      sendCta: (count: number) => string;
      successToast: (count: number) => string;
      errorToast: string;
      closeAria: string;
    };
    qrModal: {
      title: string;
      subtitle: string;
      scanHint: string;
      linkLabel: string;
      copyButton: string;
      copiedButton: string;
      shareButton: string;
      closeAria: string;
    };
    mediaModal: {
      title: string;
      subtitle: string;
      portalTitle: string;
      portalDesc: string;
      tvTitle: string;
      tvDesc: string;
      closeAria: string;
    };
  };
  chatRoom: {
    emptyTitle: string;
    emptyDescription: string;
    backToListAria: string;
    editContactName: string;
    manageGroupTitle: string;
    contactDetailsTitle: string;
    groupOnlineStatus: (members: number, online: number) => string;
    voiceCallTitle: string;
    videoCallTitle: string;
    moreOptionsAria: string;
    deleteContactMenu: string;
    deleteGroupMenu: string;
    connectionReady: string;
    connectionOffline: string;
    connectionReconnecting: string;
    loadingMessages: string;
    emptyThreadMessages: string;
    replyFallbackPhoto: string;
    replyFallbackFile: string;
    replyingTo: (name: string) => string;
    cancelReplyAria: string;
    unknownContact: string;
    typingIndicatorSingle: (name: string) => string;
  };
  bubble: {
    replyToSender: (name: string) => string;
    reactAria: string;
    forwardAria: string;
    forwardTitle: string;
    replyAria: string;
    replyTitle: string;
    deleteAria: string;
    deleteTitle: string;
    saveToDevice: string;
    saveSuccess: (fileName: string) => string;
    saveFailed: string;
    saveImageAria: string;
    uploadingPercent: (pct: number) => string;
    resend: string;
    openFileAria: (name: string) => string;
    saveFileAria: (name: string) => string;
    viewPhotoAria: (name: string) => string;
    downloadLabel: string;
    openLabel: string;
    savingLabel: string;
    zipLabel: string;
    docLabel: string;
    statusQueued: string;
    statusSending: string;
    statusSent: string;
    statusDelivered: string;
    statusRead: string;
    closeLightboxAria: string;
    downloadPhotoBtn: string;
    saveFileBtn: string;
    filePreviewTitle: string;
    linkPreviewOpening: string;
    photoFallbackName: string;
    fileFallbackName: string;
  };
  composer: {
    attachPhotoAria: string;
    attachPhotoTitle: string;
    attachFileAria: string;
    attachFileTitle: string;
    placeholderPhoto: string;
    placeholderFile: string;
    placeholderDefault: string;
    inputAria: string;
    sendAria: string;
    removeAttachmentAria: string;
    uploadingWait: string;
    imageTooLargeOrCorrupt: string;
    fileUnsupported: string;
    imageAttachmentLabel: string;
    fileAttachmentLabel: string;
  };
  shareModal: {
    title: string;
    closeAria: string;
    searchPlaceholder: string;
    searchLabel: string;
    sectionRecent: string;
    sectionDirectory: string;
    emptyResult: string;
    sending: string;
    sent: string;
    send: string;
    sharedLabel: (name: string) => string;
    photoBadge: string;
    fileBadge: string;
  };
  manageModal: {
    groupTitle: string;
    contactTitle: string;
    closeAria: string;
    groupDefaultName: string;
    groupSubtitle: (count: number) => string;
    editGroupNameLabel: string;
    groupNamePlaceholder: string;
    saveGroupNameBtn: string;
    groupMembersTitle: (count: number) => string;
    deleteGroupBtn: string;
    groupOwnerLabel: string;
    groupMemberLabel: string;
    groupEmptyMembers: string;
    contactSubtitleDefault: string;
    originalAccountNameLabel: string;
    saveNameAsLabel: string;
    contactNamePlaceholder: string;
    contactNameHint: string;
    resetDefaultNameBtn: string;
    saveNameBtn: string;
    deleteContactBtn: string;
    contactNameRequired: string;
    contactNameFailed: string;
    groupNameMinError: string;
    groupNameFailed: string;
    statusOnline: string;
    statusOffline: string;
  };
  newContactModal: {
    title: string;
    subtitle: string;
    closeAria: string;
    tabQuick: string;
    tabDirectory: string;
    phoneLabel: string;
    phonePlaceholder: string;
    nicknameLabel: string;
    nicknamePlaceholder: string;
    lookupFound: (name: string) => string;
    lookupNotFound: string;
    saveButton: string;
    syncBannerTitle: string;
    syncBannerDesc: string;
    syncButton: string;
    syncingButton: string;
    searchDirectoryPlaceholder: string;
    emptyDirectory: string;
    savedBadge: string;
    addBtn: string;
    phoneRequiredError: string;
    syncCloudUnavailable: string;
    savedCloudNotice: (name: string) => string;
    savedLocalNotice: (name: string) => string;
    addError: string;
  };
  newDirectChat: {
    title: string;
    subtitle: string;
    closeAria: string;
    modeDirect: string;
    modeGroup: string;
    syncNotice: string;
    tabSaved: string;
    tabDiscover: string;
    searchPlaceholder: string;
    searchLabel: string;
    addContactBtn: string;
    openContactsTabBtn: string;
    emptySavedTitle: string;
    emptySavedHint: string;
    emptyDiscoverTitle: string;
    emptyDiscoverHint: string;
    sectionMatched: (count: number) => string;
    sectionDirectory: (count: number) => string;
    saveNameBtn: string;
    chatBtn: string;
    deleteContactAria: (name: string) => string;
    renameModalTitle: string;
    renameLabel: string;
    renamePlaceholder: string;
    groupNameLabel: string;
    groupNamePlaceholder: string;
    groupMembersLabel: (count: number) => string;
    groupNoUsers: string;
    createGroupBtn: (count: number) => string;
    creatingBtn: string;
    groupMinMembersError: string;
    groupTitleError: string;
    phoneNumberRequiredError: string;
    contactNameRequiredError: string;
    contactNameSaveError: string;
    startChatError: string;
    createGroupError: string;
    memberFallback: string;
  };
  settings: {
    headerTitle: string;
    closeAria: string;
    profileFallbackBio: string;
    editProfileAria: string;
    saveProfileBtn: string;
    cancelEditBtn: string;
    profileSavedNotice: string;
    nameMinError: string;
    displayNameLabel: string;
    displayNamePlaceholder: string;
    bioLabel: string;
    bioPlaceholder: string;
    roleAdmin: string;
    roleMember: string;
    connectionLabel: string;
    connectionCloud: string;
    connectionLocal: string;
    phoneNotSet: string;
    sectionAccount: string;
    accountSyncTitle: string;
    accountSyncSubtitle: string;
    privacyTitle: string;
    privacySubtitle: string;
    securityTitle: string;
    securitySubtitle: string;
    sectionNotifications: string;
    notifTitle: string;
    notifSubtitle: string;
    notifEnabledNote: string;
    notifDeniedNote: string;
    notifPromptNote: string;
    notifSwitchAria: string;
    sectionOnlineStatus: string;
    onlineTitle: string;
    onlineSubtitle: string;
    onlineSwitchAria: string;
    sectionStorage: string;
    dataSaverTitle: string;
    dataSaverSubtitle: string;
    dataSaverSwitchAria: string;
    resetCacheTitle: string;
    resetCacheSubtitle: string;
    sectionLanguage: string;
    languageTitle: string;
    languageSubtitle: string;
    langIndonesian: string;
    langEnglish: string;
    sectionHelp: string;
    helpTitle: string;
    helpSubtitle: string;
    aboutTitle: string;
    aboutSubtitle: string;
    logoutBtn: string;
    logoutFooter: string;
  };
  helpModals: {
    closeAria: string;
    tabs: {
      help: string;
      feedback: string;
      terms: string;
      policy: string;
      licenses: string;
      about: string;
      sponsor: string;
    };
    helpTitle: string;
    helpSubtitle: string;
    faqItems: Array<{ q: string; a: string }>;
    faqTitle: string;
    supportContactTitle: string;
    supportContactBody: string;
    openFeedbackBtn: string;
    feedbackTitle: string;
    feedbackSubtitle: string;
    reportTypeLabel: string;
    reportTypeBug: string;
    reportTypeSuggestion: string;
    reportSubjectLabel: string;
    reportSubjectPlaceholder: string;
    reportDetailLabel: string;
    reportDetailPlaceholder: string;
    autoInfoPrefix: string;
    sendEmailBtn: string;
    copyReportBtn: string;
    copyReportAria: string;
    copiedReportNotice: string;
    openAboutBtn: string;
    termsBadge: string;
    policyBadge: string;
    termsHeadline: string;
    policyHeadline: string;
    licensesTitle: string;
    licensesSubtitle: string;
    licensesSummaries: Record<string, string>;
    aboutTitle: string;
    aboutSubtitle: string;
    aboutVersionLabel: string;
    aboutPublisherLabel: string;
    aboutDesc: string;
    aboutViewTerms: string;
    aboutViewPolicy: string;
    aboutViewLicenses: string;
    shareTitle: string;
    reportFormatLabels: {
      title: string;
      typeBug: string;
      typeSuggestion: string;
      typeLabel: string;
      subjectLabel: string;
      senderLabel: string;
      uidLabel: string;
      modeLabel: string;
      detailLabel: string;
      fallbackSubject: string;
      fallbackDetail: string;
    };
  };
  callModal: {
    videoTypeLabel: string;
    audioTypeLabel: string;
    endedTitle: string;
    errorTitle: string;
    connectedTitle: string;
    connectingTitle: string;
    callingTitle: string;
    ringingTitle: string;
    noAnswerTitle: string;
    peerActiveStatus: string;
    peerOfflineWaiting: string;
    incomingVideoSubtitle: string;
    incomingAudioSubtitle: string;
    waitingPeerAudio: string;
    waitingPeerVideo: string;
    remoteCameraOff: string;
    localVideoPreviewLabel: string;
    remoteBadgeSpeakerOn: string;
    remoteBadgeEarpiece: string;
    remoteBadgeMuted: string;
    phaseEndedFallback: string;
    phaseErrorFallback: string;
    closeWindowBtn: string;
    declineBtn: string;
    acceptBtn: string;
    muteOffAria: string;
    muteOnAria: string;
    muteLabel: string;
    unmuteLabel: string;
    micShortLabel: string;
    mutedShortLabel: string;
    speakerOnAria: string;
    speakerOffAria: string;
    speakerLabel: string;
    speakerShortLabel: string;
    earpieceLabel: string;
    cameraOffAria: string;
    cameraOnAria: string;
    cameraOnLabel: string;
    cameraOffLabel: string;
    cameraShortLabel: string;
    switchCameraAria: string;
    switchCameraLabel: string;
    flipShortLabel: string;
    endCallAria: string;
    endShortLabel: string;
  };
  confirmDialog: {
    defaultCancel: string;
  };
  auth: {
    backToLanding: string;
    title: string;
    subtitle: string;
    tabLogin: string;
    tabRegister: string;
    loginEmailLabel: string;
    loginEmailPlaceholder: string;
    passwordLabel: string;
    loginPasswordPlaceholder: string;
    registerPasswordPlaceholder: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    registerEmailLabel: string;
    registerEmailPlaceholder: string;
    rememberNotice: string;
    pendingNotice: string;
    autoVerifiedNotice: string;
    registrationClosedBanner: string;
    orDivider: string;
    continueWithGoogle: string;
    submittingGoogle: string;
    searchCountryPlaceholder: string;
    customCountryCodeBtn: string;
    customCountryCodePlaceholder: string;
    noCountryFound: string;
    termsPrefix: string;
    termsLink: string;
    privacyBetween: string;
    privacyLink: string;
    termsSuffix: string;
    submitLogin: string;
    submitRegister: string;
    submittingLogin: string;
    submittingRegister: string;
    errorFullNameMin: string;
    errorPhoneInvalid: string;
    errorEmailInvalid: string;
    errorPasswordMin: string;
    errorLoginRequired: string;
    errorRegistrationClosed: string;
    errorPreviewMode: string;
    footerPublisher: string;
    copyright: string;
  };
  pending: {
    badgeMaintenance: string;
    badgeSuspended: string;
    badgePending: string;
    badgeEmailVerify: string;
    badgeCompletePhone: string;
    titleMaintenance: string;
    titleSuspended: string;
    titlePending: string;
    titleEmailVerify: string;
    titleCompletePhone: string;
    descMaintenance: string;
    descSuspended: string;
    descPending: string;
    descEmailVerify: (email: string) => string;
    descCompletePhone: string;
    accountSummaryTitle: string;
    accountNameLabel: string;
    accountEmailLabel: string;
    accountStatusLabel: string;
    statusSuspended: string;
    statusPending: string;
    statusEmailUnverified: string;
    refreshBtn: string;
    refreshingBtn: string;
    checkEmailVerifiedBtn: string;
    checkingEmailVerifiedBtn: string;
    resendEmailBtn: string;
    resendEmailCooldownBtn: (seconds: number) => string;
    resendEmailSuccess: string;
    emailStillUnverifiedNotice: string;
    emailVerifiedActiveNotice: string;
    savePhoneBtn: string;
    savingPhoneBtn: string;
    logoutBtn: string;
  };
  app: {
    backExitToast: string;
    offlineBanner: (queuedCount: number) => string;
    reconnectingBanner: string;
    closeNetworkNoticeAria: string;
    viewContactsBtn: string;
    closeContactNoticeAria: string;
    notifBannerAria: string;
    notifBannerText: string;
    notifEnableBtn: string;
    notifDismissAria: string;
    queuedNeedInternet: string;
    uploadFailedNotice: string;
    reselectFileNotice: string;
    quotaExceededNotice: string;
    messageUnsentNotice: string;
    reconnectingNotice: string;
    newMessageFallback: string;
    groupMemberFallback: string;
    sliveChatSubtitle: string;
    sliveReadyLabel: string;
    sliveDefaultTitle: string;
    groupSubtitle: string;
    groupStatusLabel: (members: number, online: number) => string;
    groupWelcomeText: (title: string, count: number) => string;
    reselectBrokenSession: string;
    profileSavedLocalNotice: string;
    syncPhoneRequireCloud: string;
    groupDeleteRestrictedNotice: string;
    deleteGroupFailed: string;
    deleteContactFailed: string;
    callDisabledGroup: string;
    callDisabledOffline: string;
    callDisabledBusy: string;
    callDisabledPeerInactive: string;
    callStartFailed: string;
    callAcceptFailed: string;
    cameraSwitchFailed: string;
    statusReplyPrefix: (summary: string, reply: string) => string;
    deleteGroupTitle: (title: string) => string;
    deleteGroupDesc: string;
    deleteGroupConfirm: string;
    deleteContactTitle: (name: string) => string;
    deleteContactDesc: string;
    deleteContactConfirm: string;
    resetCacheTitle: string;
    resetCacheDesc: string;
    resetCacheConfirm: string;
    logoutTitle: string;
    logoutDesc: string;
    logoutConfirm: string;
  };
  phoneSync: {
    notSupported: string;
    permissionDenied: string;
    emptyBook: string;
    noPhoneNumbers: string;
    noMatchesFound: (total: number) => string;
    successResult: (saved: number, matched: number) => string;
    syncFailed: string;
  };
}

const ID_TRANSLATIONS: AppTranslations = {
  common: {
    appName: 'SMessaging',
    companyName: 'PT Media Samudera Kepri',
    close: 'Tutup',
    cancel: 'Batal',
    save: 'Simpan',
    saving: 'Menyimpan...',
    delete: 'Hapus',
    deleting: 'Menghapus...',
    back: 'Kembali',
    retry: 'Coba lagi',
    online: 'Online',
    offline: 'Offline',
    you: 'Anda',
    member: 'Anggota',
    admin: 'Admin',
    group: 'Grup',
    privateChat: 'Obrolan Privat',
    searchPlaceholder: 'Cari...',
    loading: 'Memuat...',
    copied: 'Tersalin',
    copy: 'Salin',
    reset: 'Reset',
    openChat: 'Buka Chat',
    voiceCall: 'Panggilan Suara',
    videoCall: 'Panggilan Video',
    verifiedMember: 'Anggota Terverifikasi',
    smessagingMember: 'Anggota SMessaging',
    smessagingContact: 'Kontak SMessaging',
    noResults: 'Tidak ada hasil',
    send: 'Kirim',
  },
  splash: {
    tagline: 'Menghubungkan suara & pesan Anda...',
    ariaLabel: 'Memuat SMessaging',
  },
  nav: {
    mainNavLabel: 'Navigasi Utama',
    chats: 'Chat',
    contacts: 'Kontak',
    calls: 'Panggilan',
    updates: 'Pembaruan',
    features: 'Fitur',
  },
  chats: {
    searchPlaceholder: 'Cari SMessaging...',
    searchLabel: 'Cari percakapan atau pesan',
    clearSearch: 'Bersihkan pencarian',
    filterLabel: 'Filter daftar percakapan',
    filterAll: 'Semua',
    filterUnread: 'Belum Dibaca',
    filterGroups: 'Grup',
    sponsorPillAd: 'Iklan',
    sponsorPillLabel: 'Info Sponsor',
    sponsorPillAria: 'Lihat Info Sponsor SMessaging',
    typing: 'Sedang mengetik...',
    typingWithName: (name) => `${name} sedang mengetik...`,
    emptySearch: 'Tidak ada obrolan yang cocok dengan pencarian Anda.',
    emptyList: 'Belum ada percakapan. Mulai obrolan baru sekarang.',
    noMessagesYet: 'Belum ada pesan',
    newChatAria: 'Mulai obrolan baru',
    newChatTitle: 'Obrolan Baru',
    unreadBadge: (count) => `${count} belum dibaca`,
  },
  sponsor: {
    adBadge: 'Iklan · Sponsored',
    partnerPromotion: 'Promosi Mitra',
    title: 'Promosi Resmi Mitra SMessaging',
    description:
      'Temukan solusi konektivitas dan layanan digital unggulan mitra resmi PT Media Samudera Kepri.',
    verifiedPartner: 'Mitra Terverifikasi',
    infoButton: 'Info Sponsor',
    infoButtonAria: 'Buka informasi sponsor SMessaging',
    modalTitle: 'Info Sponsor',
    modalSubtitle: 'Transparansi Iklan & Mitra Resmi SMessaging',
    modalBadge: 'Sponsor Terverifikasi',
    modalHeadline: 'Kemitraan & Promosi Resmi SMessaging',
    modalBody1:
      'Slot sponsor di SMessaging menampilkan promosi mitra terverifikasi untuk mendukung operasional layanan komunikasi gratis dan stabil.',
    modalBody2:
      'PT Media Samudera Kepri tidak pernah membagikan isi pesan pribadi, kontak, maupun riwayat panggilan Anda kepada pengiklan.',
    modalPublisherLabel: 'Pengelola: PT Media Samudera Kepri',
    modalTransparencyTitle: 'Komitmen Privasi Iklan',
    modalTransparencyBody:
      'Iklan disajikan terpisah dari ruang obrolan privat dan mematuhi Kebijakan Privasi SMessaging serta standar penayangan yang aman.',
    modalOpenPolicy: 'Baca Kebijakan Privasi & Ketentuan',
  },
  admob: {
    adBadge: 'Iklan',
    sponsoredLabel: 'Bersponsor',
    defaultCta: 'Selengkapnya',
    openAdAria: (label) => `Buka iklan ${label}`,
  },
  contacts: {
    title: 'Kontak',
    countSubtitle: (count) => `${count} kontak tersimpan`,
    syncButton: 'Sinkronkan',
    syncingButton: 'Sinkron...',
    addButton: 'Tambah',
    searchPlaceholder: 'Cari kontak SMessaging...',
    searchLabel: 'Cari kontak',
    clearSearch: 'Hapus pencarian kontak',
    dismissNotice: 'Tutup pemberitahuan',
    emptySearch: 'Kontak tidak ditemukan untuk kata kunci tersebut.',
    emptyList: 'Belum ada kontak tersimpan.',
    emptyHint: 'Tambahkan teman berdasarkan nomor HP atau sinkronkan buku telepon.',
    noNumber: 'Nomor belum ditautkan',
    originalNamePrefix: (name) => `Nama asli: ${name}`,
    registeredLabel: 'Terdaftar di SMessaging',
    localLabel: 'Kontak lokal',
    syncModalTitle: 'Hasil Sinkronisasi Kontak HP',
    syncModalFound: (count) => `${count} pengguna ditemukan dari buku telepon Anda:`,
    syncModalEmpty:
      'Belum ada kontak dari buku telepon yang terdaftar di SMessaging saat ini.',
    chatActionAria: (name) => `Buka obrolan dengan ${name}`,
    editActionAria: (name) => `Ubah nama ${name}`,
    callActionAria: (name) => `Panggil ${name}`,
    deleteActionAria: (name) => `Hapus kontak ${name}`,
    saveNameTitle: 'Simpan / Edit Nama Kontak',
    nameLabel: 'Simpan sebagai nama',
    namePlaceholder: 'Contoh: Budi (Tim Pelabuhan)',
    nameRequired: 'Nama kontak tidak boleh kosong.',
    nameSaveFailed: 'Gagal menyimpan perubahan kontak.',
  },
  calls: {
    title: 'Panggilan',
    subtitle: 'Suara, video, jadwal & panggilan cepat',
    newCallButton: 'Panggilan Baru',
    subTabListLabel: 'Sub-menu panggilan',
    tabPhone: 'Telepon',
    tabSchedule: 'Jadwal',
    tabKeypad: 'Keypad',
    tabFavorites: 'Favorit',
    searchPlaceholder: 'Cari riwayat panggilan...',
    searchLabel: 'Cari riwayat panggilan',
    clearHistoryButton: 'Bersihkan Riwayat Lokal',
    emptyHistory: 'Belum ada riwayat panggilan.',
    emptyHistoryHint: 'Ketuk ikon telepon atau "Panggilan Baru" untuk menghubungi kontak.',
    statusOutgoing: 'Keluar',
    statusIncoming: 'Masuk',
    statusMissed: 'Tak Terjawab',
    statusRejected: 'Ditolak',
    typeVideo: 'Video',
    typeAudio: 'Suara',
    durationMinutes: (mins, secs) => `${mins} mnt ${secs} dtk`,
    durationSeconds: (secs) => `${secs} dtk`,
    durationSecondsShort: (secs) => `${secs}dtk`,
    scheduleBannerTitle: 'Jadwal Panggilan Pribadi',
    scheduleBannerBody:
      'Catat jadwal panggilan penting agar Anda bisa langsung menghubungi kontak tepat waktu.',
    addScheduleButton: 'Tambah Jadwal',
    emptySchedule: 'Belum ada jadwal panggilan.',
    scheduleDue: 'Waktunya Panggilan',
    scheduleUpcoming: 'Terjadwal',
    startCallNow: 'Mulai Panggilan Sekarang',
    deleteScheduleAria: (title) => `Hapus jadwal ${title}`,
    keypadPlaceholder: 'Ketik nomor HP...',
    keypadDeleteAria: 'Hapus digit terakhir',
    keypadNotMatched: (digits) => `Nomor ${digits} belum cocok dengan kontak terdaftar.`,
    keypadMatchedBadge: 'Pengguna SMessaging Terdaftar',
    keypadHint: 'Masukkan minimal 6 digit nomor untuk memanggil atau menyimpan kontak.',
    keypadVoiceBtn: 'Panggil Suara',
    keypadVideoBtn: 'Video Call',
    keypadSaveContactBtn: 'Simpan ke Kontak',
    favoritesHeader: (count) => `${count} kontak panggilan cepat`,
    manageFavoritesBtn: 'Atur Favorit',
    emptyFavorites: 'Belum ada kontak favorit.',
    emptyFavoritesHint: 'Pilih kontak yang sering dihubungi untuk akses satu ketukan.',
    removeFavoriteAria: (name) => `Hapus ${name} dari favorit`,
    newCallModalTitle: 'Pilih Kontak untuk Dipanggil',
    noCallableContacts: 'Belum ada kontak yang tersedia untuk dipanggil.',
    addNewContactBtn: 'Tambah Kontak Baru',
    scheduleModalTitle: 'Jadwalkan Panggilan',
    scheduleTopicLabel: 'Judul / Topik Panggilan',
    scheduleTopicPlaceholder: 'Misal: Koordinasi Tim Harian',
    schedulePeerLabel: 'Pilih Kontak',
    scheduleEmptyPeers:
      'Belum ada kontak tersimpan. Tambahkan kontak terlebih dahulu sebelum menjadwalkan panggilan.',
    scheduleDateTimeLabel: 'Tanggal & Waktu',
    scheduleTypeLabel: 'Jenis Panggilan',
    scheduleVoiceOption: 'Panggilan Suara',
    scheduleVideoOption: 'Panggilan Video',
    scheduleSaveBtn: 'Simpan Jadwal',
    favoritesModalTitle: 'Kelola Kontak Favorit',
    voiceCallToAria: (name) => `Panggilan suara ke ${name}`,
    videoCallToAria: (name) => `Panggilan video ke ${name}`,
    defaultCallTopic: 'Panggilan Terjadwal',
    minDigitsError: 'Masukkan minimal 6 digit nomor terlebih dahulu.',
    saveContactPromptName: 'Kontak Panggilan',
  },
  status: {
    title: 'Pembaruan',
    subtitle: 'Status singkat berlaku 24 jam',
    createButton: 'Buat',
    myStatusCardLabel: 'Status Saya',
    emptyMyStatus: 'Ketuk untuk membuat status baru',
    statusCountMeta: (count, timeLabel) => `${count} status · ${timeLabel}`,
    addAria: 'Buat pembaruan status baru',
    sectionUnseen: 'Pembaruan Terbaru',
    sectionViewed: 'Telah Dilihat',
    emptyFeed: 'Belum ada pembaruan status dari kontak Anda.',
    emptyFeedHint: 'Status teks atau foto akan bertahan selama 24 jam.',
    privacyFooter: 'Pembaruan status dibagikan secara aman ke sesama anggota.',
    remainingHours: (hours) => `Sisa ${hours} jam`,
    remainingMinutes: (mins) => `Sisa ${mins} menit`,
    composerTitle: 'Buat Status 24 Jam',
    modeText: 'Teks',
    modePhoto: 'Foto',
    modeCamera: 'Kamera',
    bgColorLabel: 'Warna Latar',
    textPlaceholder: 'Bagikan kabar hari ini...',
    pickFromGallery: 'Pilih Foto dari Galeri',
    chooseAnotherPhoto: 'Pilih Foto Lain',
    openCameraBtn: 'Buka Kamera',
    capturePhotoBtn: 'Ambil Foto',
    retakePhotoBtn: 'Ulangi Foto',
    captionPlaceholder: 'Tambahkan keterangan foto (opsional)...',
    publishTextBtn: 'Terbitkan Status',
    publishPhotoBtn: 'Terbitkan Foto Status',
    publishingBtn: 'Menerbitkan...',
    emptyTextError: 'Tulis teks status terlebih dahulu.',
    emptyPhotoError: 'Pilih atau ambil foto terlebih dahulu.',
    publishFailedError: 'Gagal menerbitkan status. Periksa koneksi internet Anda.',
    viewerCount: (count) => `Dilihat ${count}`,
    deleteStatusAria: 'Hapus status ini',
    prevStatusAria: 'Status sebelumnya',
    nextStatusAria: 'Status berikutnya',
    replySentNotice: 'Balasan status terkirim ke obrolan!',
    replyPlaceholder: (name) => `Balas status ${name}...`,
    sendReplyAria: 'Kirim balasan status',
    cameraUnsupportedError: 'Kamera tidak didukung di peramban ini.',
    cameraPermissionError: 'Izin kamera ditolak atau kamera sedang dipakai aplikasi lain.',
    sampleStatus1: 'Siap terhubung dengan rekan dan tim hari ini melalui SMessaging.',
    sampleStatus2: 'Pembaruan status teks cepat berlaku selama 24 jam penuh.',
    announcementSectionTitle: 'Pengumuman Resmi SMessaging',
    announcementOfficialBadge: 'Info Resmi',
    announcementTypeWarning: 'Pemberitahuan',
    announcementTypeRelease: 'Rilis Baru',
  },
  features: {
    title: 'Fitur',
    subtitle: 'Layanan & alat cepat SMessaging',
    settingsShortcutAria: 'Buka Pengaturan Aplikasi',
    profileFallbackBio: 'Siap terhubung di SMessaging',
    profileButton: 'Profil',
    broadcastTitle: 'Siaran Pesan (Broadcast)',
    broadcastDesc: 'Kirim pesan atau pengumuman ke beberapa kontak sekaligus',
    qrTitle: 'Tautan & QR Profil Saya',
    qrDesc: 'Bagikan tautan atau kode QR Anda untuk terhubung secara global',
    mediaTitle: 'Berita & TV Samudera Kepri',
    mediaDesc: 'Baca berita terkini & tonton siaran Samudera Kepri',
    settingsTitle: 'Pengaturan Aplikasi',
    settingsDesc: 'Notifikasi, privasi, bahasa, cadangan Google Drive, bantuan & akun',
    shareTitle: 'Bagikan Aplikasi SMessaging',
    shareDesc: 'Ajak teman & kolega bergabung di SMessaging',
    shareCopiedToast: 'Tautan SMessaging disalin ke papan klip!',
    shareInviteText:
      'Ayo terhubung di SMessaging — aplikasi chat, suara, dan panggilan video resmi dari PT Media Samudera Kepri:',
    shareInviteTitle: 'SMessaging — Global Connection',
    broadcastModal: {
      title: 'Siaran Pesan (Broadcast)',
      subtitle: 'Kirim pesan atau pengumuman ke beberapa kontak sekaligus secara privat',
      searchPlaceholder: 'Cari kontak...',
      selectAll: 'Pilih Semua',
      clearSelection: 'Kosongkan',
      selectedCount: (count) => `${count} kontak dipilih`,
      emptyContacts: 'Belum ada kontak yang tersedia untuk dikirimi siaran.',
      messageLabel: 'Pesan Siaran',
      messagePlaceholder: 'Tulis pesan atau pengumuman yang ingin dikirim...',
      sending: 'Mengirim...',
      sendCta: (count) =>
        count > 0 ? `Kirim ke ${count} Kontak` : 'Kirim Siaran',
      successToast: (count) => `Siaran berhasil dikirim ke ${count} kontak.`,
      errorToast: 'Gagal mengirim siaran pesan. Silakan coba lagi.',
      closeAria: 'Tutup modal siaran pesan',
    },
    qrModal: {
      title: 'Tautan & QR Profil Saya',
      subtitle: 'Pindai kode QR atau bagikan tautan resmi untuk terhubung di SMessaging.',
      scanHint: 'Pindai dengan kamera ponsel untuk membuka SMessaging',
      linkLabel: 'Tautan Resmi SMessaging',
      copyButton: 'Salin Tautan',
      copiedButton: 'Tersalin',
      shareButton: 'Bagikan',
      closeAria: 'Tutup modal kode QR',
    },
    mediaModal: {
      title: 'Berita & TV Samudera Kepri',
      subtitle: 'Akses portal berita resmi dan siaran video Samudera Kepri.',
      portalTitle: 'Portal Berita Samudera Kepri',
      portalDesc: 'Berita terkini Kepulauan Riau, nasional & informasi publik',
      tvTitle: 'Samudera Kepri TV',
      tvDesc: 'Tonton siaran berita, liputan & tayangan video resmi',
      closeAria: 'Tutup modal berita dan TV',
    },
  },
  chatRoom: {
    emptyTitle: 'SMessaging — Siap Terhubung',
    emptyDescription:
      'Pilih percakapan di sisi kiri untuk bertukar pesan, foto, dan panggilan suara/video secara real-time.',
    backToListAria: 'Kembali ke daftar chat',
    editContactName: 'Edit nama kontak',
    manageGroupTitle: 'Kelola grup & anggota',
    contactDetailsTitle: 'Lihat detail kontak',
    groupOnlineStatus: (members, online) => `${members} anggota · ${online} online`,
    voiceCallTitle: 'Panggilan Suara',
    videoCallTitle: 'Panggilan Video',
    moreOptionsAria: 'Opsi lanjutan obrolan',
    deleteContactMenu: 'Hapus Kontak & Chat',
    deleteGroupMenu: 'Hapus Grup Permanen',
    connectionReady: 'Koneksi real-time siap',
    connectionOffline: 'Anda sedang offline. Pesan baru akan dikirim otomatis saat online.',
    connectionReconnecting: 'Menyambungkan ulang koneksi real-time...',
    loadingMessages: 'Memuat riwayat percakapan...',
    emptyThreadMessages: 'Belum ada pesan di sini. Mulailah menyapa sekarang!',
    replyFallbackPhoto: 'Foto',
    replyFallbackFile: 'Berkas',
    replyingTo: (name) => `Membalas ${name}`,
    cancelReplyAria: 'Batalkan balasan',
    unknownContact: 'Kontak',
    typingIndicatorSingle: (name) => `${name} sedang mengetik`,
  },
  bubble: {
    replyToSender: (name) => `Balas ke ${name}`,
    reactAria: 'Beri reaksi emoji',
    forwardAria: 'Teruskan pesan',
    forwardTitle: 'Teruskan / Bagikan pesan',
    replyAria: 'Balas pesan',
    replyTitle: 'Balas pesan',
    deleteAria: 'Hapus pesan',
    deleteTitle: 'Hapus pesan',
    saveToDevice: 'Simpan ke perangkat',
    saveSuccess: (fileName) => `Tersimpan: ${fileName}`,
    saveFailed: 'Gagal menyimpan lampiran ke perangkat.',
    saveImageAria: 'Simpan gambar ke perangkat',
    uploadingPercent: (pct) => `Mengunggah ${pct}%`,
    resend: 'Kirim Ulang',
    openFileAria: (name) => `Buka berkas ${name}`,
    saveFileAria: (name) => `Simpan berkas ${name}`,
    viewPhotoAria: (name) => `Lihat foto ${name}`,
    downloadLabel: 'Unduh',
    openLabel: 'Buka',
    savingLabel: 'Menyimpan...',
    zipLabel: 'Arsip ZIP',
    docLabel: 'Dokumen',
    statusQueued: 'Menunggu jaringan (antrean)',
    statusSending: 'Mengirim...',
    statusSent: 'Terkirim',
    statusDelivered: 'Diterima',
    statusRead: 'Dibaca',
    closeLightboxAria: 'Tutup pratinjau media',
    downloadPhotoBtn: 'Simpan Foto',
    saveFileBtn: 'Simpan Berkas ke Perangkat',
    filePreviewTitle: 'Pratinjau Dokumen',
    linkPreviewOpening: 'Buka tautan',
    photoFallbackName: 'Foto SMessaging',
    fileFallbackName: 'Lampiran',
  },
  composer: {
    attachPhotoAria: 'Kirim foto',
    attachPhotoTitle: 'Kirim Foto (JPG/PNG/WebP/GIF)',
    attachFileAria: 'Lampirkan berkas dokumen atau ZIP',
    attachFileTitle: 'Kirim Berkas (.zip, .pdf, dokumen)',
    placeholderPhoto: 'Tambahkan keterangan foto...',
    placeholderFile: 'Tambahkan keterangan berkas...',
    placeholderDefault: 'Ketik pesan...',
    inputAria: 'Ketik pesan untuk dikirim',
    sendAria: 'Kirim pesan',
    removeAttachmentAria: 'Hapus lampiran',
    uploadingWait: 'Sedang memproses lampiran...',
    imageTooLargeOrCorrupt: 'Gambar gagal diproses. Pastikan ukuran dan format sesuai.',
    fileUnsupported: 'Format berkas tidak didukung atau ukurannya melebihi batas.',
    imageAttachmentLabel: 'Lampiran Foto',
    fileAttachmentLabel: 'Lampiran Berkas',
  },
  shareModal: {
    title: 'Teruskan / Bagikan Pesan',
    closeAria: 'Tutup dialog bagikan',
    searchPlaceholder: 'Cari obrolan atau kontak...',
    searchLabel: 'Cari tujuan obrolan',
    sectionRecent: 'Obrolan Terkini',
    sectionDirectory: 'Direktori Anggota SMessaging',
    emptyResult: 'Tujuan obrolan tidak ditemukan.',
    sending: 'Mengirim...',
    sent: 'Terkirim',
    send: 'Kirim',
    sharedLabel: (name) => `Diteruskan ke ${name}`,
    photoBadge: 'Lampiran Foto',
    fileBadge: 'Lampiran Berkas',
  },
  manageModal: {
    groupTitle: 'Kelola Grup',
    contactTitle: 'Detail & Nama Kontak',
    closeAria: 'Tutup panel pengelolaan',
    groupDefaultName: 'Grup SMessaging',
    groupSubtitle: (count) => `${count} anggota grup`,
    editGroupNameLabel: 'Ubah Nama Grup',
    groupNamePlaceholder: 'Nama grup baru...',
    saveGroupNameBtn: 'Simpan Nama Grup',
    groupMembersTitle: (count) => `Anggota Grup (${count})`,
    deleteGroupBtn: 'Hapus Grup Secara Permanen',
    groupOwnerLabel: 'Pembuat Grup',
    groupMemberLabel: 'Anggota',
    groupEmptyMembers: 'Daftar anggota grup disinkronkan dari server.',
    contactSubtitleDefault: 'Kontak Privat SMessaging',
    originalAccountNameLabel: 'Nama Asli Akun',
    saveNameAsLabel: 'Simpan sebagai nama panggilan',
    contactNamePlaceholder: 'Masukkan nama panggilan...',
    contactNameHint:
      'Nama panggilan hanya mengubah tampilan di akun Anda sendiri.',
    resetDefaultNameBtn: 'Kembalikan Nama Asli',
    saveNameBtn: 'Simpan Nama',
    deleteContactBtn: 'Hapus Kontak & Obrolan',
    contactNameRequired: 'Nama kontak tidak boleh kosong.',
    contactNameFailed: 'Gagal menyimpan nama kontak.',
    groupNameMinError: 'Nama grup minimal 2 karakter.',
    groupNameFailed: 'Gagal mengubah nama grup.',
    statusOnline: 'Online',
    statusOffline: 'Offline',
  },
  newContactModal: {
    title: 'Tambah Kontak Baru',
    subtitle: 'Simpan pengguna berdasarkan nomor HP atau dari direktori',
    closeAria: 'Tutup tambah kontak',
    tabQuick: 'Berdasarkan Nomor',
    tabDirectory: 'Direktori',
    phoneLabel: 'Nomor Telepon / HP',
    phonePlaceholder: '+6281234567890',
    nicknameLabel: 'Nama Panggilan / Kontak',
    nicknamePlaceholder: 'Contoh: Andi (Kantor Pusat)',
    lookupFound: (name) => `Pengguna terdaftar ditemukan: ${name}`,
    lookupNotFound:
      'Nomor belum terdaftar di Cloud; kontak akan disimpan secara lokal.',
    saveButton: 'Simpan Kontak',
    syncBannerTitle: 'Sinkronkan Buku Telepon',
    syncBannerDesc:
      'Temukan teman di buku telepon HP yang sudah terdaftar di SMessaging.',
    syncButton: 'Sinkronkan',
    syncingButton: 'Memindai...',
    searchDirectoryPlaceholder: 'Cari nama atau nomor di direktori...',
    emptyDirectory: 'Tidak ada pengguna lain di direktori saat ini.',
    savedBadge: 'Tersimpan',
    addBtn: 'Simpan',
    phoneRequiredError: 'Masukkan nomor telepon yang valid (minimal 6 digit).',
    syncCloudUnavailable: 'Sinkronisasi membutuhkan koneksi Cloud SMessaging aktif.',
    savedCloudNotice: (name) => `Kontak "${name}" disimpan ke akun Anda.`,
    savedLocalNotice: (name) => `Kontak lokal "${name}" ditambahkan.`,
    addError: 'Gagal menyimpan kontak baru.',
  },
  newDirectChat: {
    title: 'Obrolan & Grup Baru',
    subtitle: 'Mulai percakapan pribadi atau buat ruang grup tim',
    closeAria: 'Tutup modal obrolan baru',
    modeDirect: 'Chat Privat',
    modeGroup: 'Buat Grup',
    syncNotice: 'Direktori anggota disinkronkan secara real-time.',
    tabSaved: 'Kontak Tersimpan',
    tabDiscover: 'Semua Anggota',
    searchPlaceholder: 'Cari nama atau nomor telepon...',
    searchLabel: 'Cari kontak atau anggota',
    addContactBtn: 'Tambah Kontak',
    openContactsTabBtn: 'Buka Tab Kontak',
    emptySavedTitle: 'Belum ada kontak yang disimpan.',
    emptySavedHint:
      'Simpan kontak terlebih dahulu atau telusuri tab "Semua Anggota".',
    emptyDiscoverTitle: 'Tidak ada anggota ditemukan.',
    emptyDiscoverHint: 'Coba kata kunci lain atau periksa koneksi Anda.',
    sectionMatched: (count) => `Kontak Tersimpan (${count})`,
    sectionDirectory: (count) => `Direktori SMessaging (${count})`,
    saveNameBtn: 'Simpan Nama',
    chatBtn: 'Chat',
    deleteContactAria: (name) => `Hapus ${name} dari kontak`,
    renameModalTitle: 'Simpan Nama Kontak',
    renameLabel: 'Nama tampilan di perangkat Anda',
    renamePlaceholder: 'Masukkan nama kontak...',
    groupNameLabel: 'Nama Grup Baru',
    groupNamePlaceholder: 'Contoh: Tim Operasional Kepri',
    groupMembersLabel: (count) => `Pilih Anggota Grup (${count} dipilih)`,
    groupNoUsers: 'Belum ada anggota lain yang tersedia untuk dimasukkan ke grup.',
    createGroupBtn: (count) => `Buat Grup (${count})`,
    creatingBtn: 'Membuat Grup...',
    groupMinMembersError: 'Pilih minimal 1 anggota selain Anda.',
    groupTitleError: 'Nama grup wajib diisi minimal 2 karakter.',
    phoneNumberRequiredError: 'Nomor telepon wajib diisi minimal 6 digit.',
    contactNameRequiredError: 'Nama kontak tidak boleh kosong.',
    contactNameSaveError: 'Gagal menyimpan nama kontak.',
    startChatError: 'Gagal membuka ruang obrolan.',
    createGroupError: 'Gagal membuat grup baru.',
    memberFallback: 'Anggota',
  },
  settings: {
    headerTitle: 'Profil & Pengaturan',
    closeAria: 'Tutup panel profil dan pengaturan',
    profileFallbackBio: 'Siap terhubung di SMessaging',
    editProfileAria: 'Ubah Profil',
    saveProfileBtn: 'Simpan Perubahan',
    cancelEditBtn: 'Batal',
    profileSavedNotice: 'Profil berhasil diperbarui.',
    nameMinError: 'Nama tampilan minimal 2 karakter.',
    displayNameLabel: 'Nama Tampilan',
    displayNamePlaceholder: 'Masukkan nama Anda',
    bioLabel: 'Status / Bio Singkat',
    bioPlaceholder: 'Contoh: Tersedia di SMessaging',
    roleAdmin: 'Admin Operator',
    roleMember: 'Anggota Terverifikasi',
    connectionLabel: 'Status Koneksi',
    connectionCloud: 'Cloud Firebase Aktif',
    connectionLocal: 'Simulasi Lokal',
    phoneNotSet: 'Nomor belum tertaut',
    sectionAccount: 'Akun & Keamanan',
    accountSyncTitle: 'Sinkronisasi Akun',
    accountSyncSubtitle: 'Profil, kontak, & preferensi tersinkron otomatis',
    privacyTitle: 'Privasi & Ketentuan',
    privacySubtitle: 'Kebijakan privasi serta aturan penggunaan',
    securityTitle: 'Keamanan & Lisensi',
    securitySubtitle: 'Enkripsi sesi & komponen open-source',
    sectionNotifications: 'Notifikasi & Suara',
    notifTitle: 'Notifikasi & Nada Dering',
    notifSubtitle: 'Pemberitahuan pesan masuk & panggilan berdering',
    notifEnabledNote: 'Izin notifikasi perangkat sudah aktif.',
    notifDeniedNote: 'Izin notifikasi diblokir. Aktifkan lewat pengaturan peramban/HP.',
    notifPromptNote: 'Ketuk sakelar atau izinkan agar notifikasi tampil saat latar belakang.',
    notifSwitchAria: 'Aktifkan atau nonaktifkan notifikasi dan suara',
    sectionOnlineStatus: 'Privasi Kehadiran',
    onlineTitle: 'Tampilkan Status Online',
    onlineSubtitle: 'Perlihatkan saat Anda sedang aktif di SMessaging',
    onlineSwitchAria: 'Aktifkan atau nonaktifkan status online',
    sectionStorage: 'Data & Penyimpanan',
    dataSaverTitle: 'Mode Hemat Data',
    dataSaverSubtitle: 'Kompres foto lebih ringkas & hemat kuota panggilan video',
    dataSaverSwitchAria: 'Aktifkan atau nonaktifkan mode hemat data',
    resetCacheTitle: 'Reset Cache Percakapan Lokal',
    resetCacheSubtitle: 'Bersihkan cache pesan peramban tanpa keluar dari akun',
    sectionLanguage: 'Tampilan & Bahasa',
    languageTitle: 'Bahasa Aplikasi',
    languageSubtitle:
      'Pilih bahasa antarmuka aplikasi yang paling nyaman untuk Anda.',
    langIndonesian: 'Indonesia',
    langEnglish: 'English',
    sectionHelp: 'Bantuan & Tentang',
    helpTitle: 'Pusat Bantuan & Masukan',
    helpSubtitle: 'FAQ penggunaan, laporkan kendala, atau beri saran',
    aboutTitle: 'Tentang SMessaging',
    aboutSubtitle: 'Versi aplikasi, penerbit resmi & info mitra sponsor',
    logoutBtn: 'Keluar dari Akun',
    logoutFooter: 'SMessaging · PT Media Samudera Kepri',
  },
  helpModals: {
    closeAria: 'Tutup modal informasi',
    tabs: {
      help: 'Bantuan',
      feedback: 'Masukan',
      terms: 'Ketentuan',
      policy: 'Privasi',
      licenses: 'Lisensi',
      about: 'Tentang',
      sponsor: 'Info Sponsor',
    },
    helpTitle: 'Pusat Bantuan',
    helpSubtitle: 'Panduan penggunaan cepat SMessaging',
    faqItems: [
      {
        q: 'Bagaimana cara memulai obrolan baru atau membuat grup?',
        a: 'Ketuk tombol + di halaman Chat atau buka menu Fitur > Obrolan & Grup Baru, lalu pilih kontak tersimpan atau buat grup dengan banyak anggota.',
      },
      {
        q: 'Mengapa pesan berstatus jam (antrean)?',
        a: 'Perangkat Anda sedang tidak terhubung ke internet. Pesan tetap aman tersimpan dan otomatis terkirim saat jaringan kembali online.',
      },
      {
        q: 'Bagaimana cara melakukan panggilan suara atau video?',
        a: 'Buka obrolan privat 1-on-1 lalu ketuk ikon Telepon atau Kamera Video di pojok kanan atas, atau gunakan tab Panggilan di bawah.',
      },
      {
        q: 'Bagaimana cara mengubah nama kontak?',
        a: 'Buka tab Kontak, lalu ketuk ikon pensil di samping kontak. Perubahan nama panggilan hanya terlihat di akun Anda sendiri.',
      },
    ],
    faqTitle: 'Pertanyaan Umum (FAQ)',
    supportContactTitle: 'Butuh bantuan lebih lanjut?',
    supportContactBody:
      'Tim dukungan PT Media Samudera Kepri siap membantu kendala akun, bug, atau saran fitur baru.',
    openFeedbackBtn: 'Kirim Laporan / Masukan',
    feedbackTitle: 'Kirim Masukan & Laporan',
    feedbackSubtitle: 'Laporkan kendala teknis atau usulkan fitur baru',
    reportTypeLabel: 'Kategori Laporan',
    reportTypeBug: 'Laporkan Kendala (Bug)',
    reportTypeSuggestion: 'Saran Fitur Baru',
    reportSubjectLabel: 'Judul Singkat',
    reportSubjectPlaceholder: 'Contoh: Suara panggilan terputus saat ganti jaringan',
    reportDetailLabel: 'Detail Kejadian / Masukan',
    reportDetailPlaceholder: 'Jelaskan langkah atau saran Anda secara singkat...',
    autoInfoPrefix: 'Info otomatis:',
    sendEmailBtn: 'Kirim via Email Resmi',
    copyReportBtn: 'Salin Laporan',
    copyReportAria: 'Salin laporan ini',
    copiedReportNotice: 'Teks laporan disalin ke clipboard.',
    openAboutBtn: 'Lihat Info Aplikasi',
    termsBadge: 'Syarat & Ketentuan Penggunaan',
    policyBadge: 'Kebijakan Privasi Resmi',
    termsHeadline: 'Ketentuan Layanan SMessaging',
    policyHeadline: 'Perlindungan Data & Privasi Pengguna',
    licensesTitle: 'Lisensi Sumber Terbuka',
    licensesSubtitle: 'Pustaka open-source yang digunakan oleh SMessaging',
    licensesSummaries: {
      React: 'Pustaka UI deklaratif untuk antarmuka web dan hybrid.',
      'Tailwind CSS': 'Framework utilitas CSS untuk tata letak responsif.',
      'Lucide React': 'Koleksi ikon vektor ringan berlisensi MIT.',
      'Firebase JS SDK': 'Layanan autentikasi, Cloud Firestore, dan Realtime Database.',
      'Capacitor': 'Runtime lintas platform untuk aplikasi Android & Web.',
      'Vite': 'Bundler modern dan server pengembangan cepat.',
    },
    aboutTitle: 'Tentang SMessaging',
    aboutSubtitle: 'Aplikasi Pesan & Panggilan Real-time Resmi',
    aboutVersionLabel: 'Versi Rilis',
    aboutPublisherLabel: 'Penerbit Resmi',
    aboutDesc:
      'SMessaging menghadirkan komunikasi pesan instan, berbagi lampiran aman, status 24 jam, dan panggilan suara/video WebRTC untuk menghubungkan komunitas Anda.',
    aboutViewTerms: 'Ketentuan Layanan',
    aboutViewPolicy: 'Kebijakan Privasi',
    aboutViewLicenses: 'Lisensi Open-Source',
    shareTitle: 'Laporan Pengguna SMessaging',
    reportFormatLabels: {
      title: 'Laporan Masukan SMessaging',
      typeBug: 'Bug / Kendala',
      typeSuggestion: 'Saran Fitur',
      typeLabel: 'Kategori',
      subjectLabel: 'Subjek',
      senderLabel: 'Pengirim',
      uidLabel: 'ID Akun',
      modeLabel: 'Mode Koneksi',
      detailLabel: 'Deskripsi',
      fallbackSubject: 'Laporan Aplikasi SMessaging',
      fallbackDetail: '(Belum ada detail tambahan)',
    },
  },
  callModal: {
    videoTypeLabel: 'Panggilan Video',
    audioTypeLabel: 'Panggilan Suara',
    endedTitle: 'Panggilan Berakhir',
    errorTitle: 'Panggilan Terkendala',
    connectedTitle: 'Terhubung',
    connectingTitle: 'Menyambungkan...',
    callingTitle: 'Memanggil...',
    ringingTitle: 'Berdering...',
    noAnswerTitle: 'Tidak ada jawaban',
    peerActiveStatus: 'Aktif',
    peerOfflineWaiting: 'Pengguna tidak aktif · Menunggu tersambung',
    incomingVideoSubtitle: 'Panggilan video masuk dari SMessaging',
    incomingAudioSubtitle: 'Panggilan suara masuk dari SMessaging',
    waitingPeerAudio: 'Menunggu lawan bicara bergabung...',
    waitingPeerVideo: 'Menunggu video lawan bicara...',
    remoteCameraOff: 'Kamera lawan bicara dimatikan',
    localVideoPreviewLabel: 'Anda',
    remoteBadgeSpeakerOn: 'Speaker Aktif',
    remoteBadgeEarpiece: 'Earpiece',
    remoteBadgeMuted: 'Mikrofon Bisu',
    phaseEndedFallback: 'Sesi panggilan telah ditutup.',
    phaseErrorFallback: 'Terjadi gangguan sambungan WebRTC.',
    closeWindowBtn: 'Tutup Jendela Panggilan',
    declineBtn: 'Tolak',
    acceptBtn: 'Terima',
    muteOffAria: 'Bisukan mikrofon',
    muteOnAria: 'Aktifkan mikrofon',
    muteLabel: 'Bisukan',
    unmuteLabel: 'Aktifkan Mic',
    micShortLabel: 'Mikrofon',
    mutedShortLabel: 'Bisu',
    speakerOnAria: 'Matikan speaker dan gunakan earpiece',
    speakerOffAria: 'Aktifkan speaker',
    speakerLabel: 'Speaker',
    speakerShortLabel: 'Speaker',
    earpieceLabel: 'Earpiece',
    cameraOffAria: 'Matikan kamera',
    cameraOnAria: 'Nyalakan kamera',
    cameraOnLabel: 'Kamera Mati',
    cameraOffLabel: 'Kamera Aktif',
    cameraShortLabel: 'Kamera',
    switchCameraAria: 'Ganti kamera depan atau belakang',
    switchCameraLabel: 'Putar Kamera',
    flipShortLabel: 'Putar',
    endCallAria: 'Akhiri panggilan',
    endShortLabel: 'Akhiri',
  },
  confirmDialog: {
    defaultCancel: 'Batal',
  },
  auth: {
    backToLanding: 'Kembali ke Halaman Utama',
    title: 'Masuk ke SMessaging',
    subtitle: 'Akses percakapan aman, panggilan suara/video, dan sinkronisasi kontak Anda.',
    tabLogin: 'Masuk',
    tabRegister: 'Daftar Akun',
    loginEmailLabel: 'Email Terdaftar',
    loginEmailPlaceholder: 'nama@email.com',
    passwordLabel: 'Kata Sandi',
    loginPasswordPlaceholder: 'Masukkan kata sandi',
    registerPasswordPlaceholder: 'Minimal 6 karakter',
    fullNameLabel: 'Nama Lengkap',
    fullNamePlaceholder: 'Nama lengkap Anda',
    phoneLabel: 'Nomor Telepon / HP',
    phonePlaceholder: '+6281234567890',
    registerEmailLabel: 'Alamat Email',
    registerEmailPlaceholder: 'nama@email.com',
    rememberNotice: 'Sesi autentikasi tetap aman tersimpan di perangkat Anda.',
    pendingNotice:
      'Akun baru langsung aktif seketika dengan kunci enkripsi perangkat lokal setelah mendaftar.',
    autoVerifiedNotice:
      'Daftar dengan email dan nomor telepon internasional — akun Anda langsung aktif dan siap bertukar pesan terenkripsi.',
    registrationClosedBanner:
      'Pendaftaran anggota baru sedang ditutup sementara oleh pengelola. Silakan masuk jika Anda sudah memiliki akun.',
    orDivider: 'atau',
    continueWithGoogle: 'Lanjutkan dengan Google',
    submittingGoogle: 'Menghubungkan Google...',
    searchCountryPlaceholder: 'Cari negara atau kode (+62, +1, +65)...',
    customCountryCodeBtn: 'Masukkan Kode Negara Lain',
    customCountryCodePlaceholder: 'Contoh: +852',
    noCountryFound: 'Negara tidak ditemukan. Gunakan tombol kode kustom di bawah.',
    termsPrefix: 'Dengan melanjutkan, Anda menyetujui ',
    termsLink: 'Syarat & Ketentuan',
    privacyBetween: ' serta ',
    privacyLink: 'Kebijakan Privasi',
    termsSuffix: ' resmi SMessaging.',
    submitLogin: 'Masuk Sekarang',
    submitRegister: 'Buat Akun SMessaging',
    submittingLogin: 'Memverifikasi...',
    submittingRegister: 'Mendaftarkan akun...',
    errorFullNameMin: 'Nama lengkap wajib diisi minimal 2 karakter.',
    errorPhoneInvalid: 'Masukkan nomor telepon internasional yang valid.',
    errorEmailInvalid: 'Format alamat email tidak valid.',
    errorPasswordMin: 'Kata sandi minimal 6 karakter.',
    errorLoginRequired: 'Masukkan email dan kata sandi terlebih dahulu.',
    errorRegistrationClosed: 'Pendaftaran akun baru saat ini sedang ditutup sementara.',
    errorPreviewMode: 'Konfigurasi Firebase belum aktif di lingkungan pratinjau.',
    footerPublisher: 'Diterbitkan secara resmi oleh PT Media Samudera Kepri',
    copyright: '© 2026 PT Media Samudera Kepri. Seluruh hak cipta dilindungi.',
  },
  pending: {
    badgeMaintenance: 'Pemeliharaan Sistem',
    badgeSuspended: 'Akun Ditangguhkan',
    badgePending: 'Menunggu Persetujuan',
    badgeEmailVerify: 'Verifikasi Email',
    badgeCompletePhone: 'Lengkapi Nomor Telepon',
    titleMaintenance: 'SMessaging Sedang Pemeliharaan',
    titleSuspended: 'Akses Akun Ditangguhkan',
    titlePending: 'Akun Anda Sedang Ditinjau',
    titleEmailVerify: 'Verifikasi Alamat Email Anda',
    titleCompletePhone: 'Lengkapi Nomor Telepon',
    descMaintenance:
      'Kami sedang melakukan pemeliharaan terjadwal untuk menjaga stabilitas layanan. Silakan periksa kembali beberapa saat lagi.',
    descSuspended:
      'Akun Anda sementara ditangguhkan oleh pengelola. Hubungi admin PT Media Samudera Kepri untuk informasi lebih lanjut.',
    descPending:
      'Akun lama Anda masih berstatus menunggu aktivasi. Verifikasi email Anda atau ketuk Periksa Status Sekarang agar sistem mengaktifkan akses Anda.',
    descEmailVerify: (email) =>
      `Kami telah mengirimkan tautan verifikasi asli ke ${email}. Buka kotak masuk atau folder spam Anda, klik tautan verifikasi, lalu tekan tombol cek ulang di bawah.`,
    descCompletePhone:
      'Untuk terhubung dengan kontak global di SMessaging, masukkan nomor telepon internasional Anda (format E.164).',
    accountSummaryTitle: 'Informasi Akun',
    accountNameLabel: 'Nama Pengguna',
    accountEmailLabel: 'Email Terdaftar',
    accountStatusLabel: 'Status Saat Ini',
    statusSuspended: 'Ditangguhkan',
    statusPending: 'Menunggu Aktivasi',
    statusEmailUnverified: 'Menunggu Verifikasi Email',
    refreshBtn: 'Periksa Status Sekarang',
    refreshingBtn: 'Memeriksa...',
    checkEmailVerifiedBtn: 'Saya Sudah Verifikasi / Cek Ulang',
    checkingEmailVerifiedBtn: 'Memeriksa Verifikasi...',
    resendEmailBtn: 'Kirim Ulang Email Verifikasi',
    resendEmailCooldownBtn: (seconds) => `Kirim Ulang (${seconds} dtk)`,
    resendEmailSuccess: 'Email verifikasi baru telah dikirim. Periksa kotak masuk atau spam Anda.',
    emailStillUnverifiedNotice:
      'Email belum terverifikasi di server. Pastikan Anda sudah mengklik tautan dari email SMessaging.',
    emailVerifiedActiveNotice: 'Email terverifikasi! Mempersiapkan akun Anda...',
    savePhoneBtn: 'Simpan Nomor & Lanjutkan',
    savingPhoneBtn: 'Menyimpan...',
    logoutBtn: 'Keluar dari Akun',
  },
  app: {
    backExitToast: 'Tekan kembali sekali lagi untuk keluar',
    offlineBanner: (queuedCount) =>
      `Koneksi internet perangkat terputus.${queuedCount > 0 ? ` ${queuedCount} pesan menunggu dikirim.` : ''}`,
    reconnectingBanner: 'Menyambungkan ulang koneksi...',
    closeNetworkNoticeAria: 'Tutup pemberitahuan koneksi',
    viewContactsBtn: 'Lihat Kontak',
    closeContactNoticeAria: 'Tutup pemberitahuan kontak',
    notifBannerAria: 'Aktifkan izin notifikasi dan suara',
    notifBannerText:
      'Aktifkan notifikasi & nada dering agar pesan dan panggilan muncul di layar luar HP.',
    notifEnableBtn: 'Aktifkan Notifikasi',
    notifDismissAria: 'Tutup banner izin notifikasi',
    queuedNeedInternet: 'Menunggu koneksi internet untuk mengunggah berkas.',
    uploadFailedNotice: 'Gagal mengunggah berkas ke cloud. Ketuk Kirim Ulang.',
    reselectFileNotice: 'Pilih ulang berkas jika halaman sempat dimuat ulang.',
    quotaExceededNotice:
      'Penyimpanan lokal peramban penuh. Hapus pesan berlampiran lama atau reset cache agar perubahan tersimpan.',
    messageUnsentNotice: 'Sebagian pesan belum terkirim. Periksa koneksi internet Anda.',
    reconnectingNotice:
      'Koneksi sedang menyambungkan ulang. Pesan akan otomatis terkirim saat terhubung.',
    newMessageFallback: 'Pesan baru',
    groupMemberFallback: 'Anggota Grup',
    sliveChatSubtitle: 'SLive · Tujuan Obrolan',
    sliveReadyLabel: 'Siap kirim pesan',
    sliveDefaultTitle: 'Obrolan SLive',
    groupSubtitle: 'Grup SMessaging',
    groupStatusLabel: (members, online) => `${members} anggota · ${online} online`,
    groupWelcomeText: (title, count) => `Grup "${title}" dibuat dengan ${count} anggota.`,
    reselectBrokenSession:
      'Berkas perlu dipilih ulang karena sesi unggah sebelumnya terputus.',
    profileSavedLocalNotice: 'Profil disimpan lokal; sinkronisasi ke Firestore tertunda.',
    syncPhoneRequireCloud:
      'Sinkronisasi buku telepon ke server SMessaging memerlukan akun aktif yang terhubung ke Cloud.',
    groupDeleteRestrictedNotice:
      'Hanya pembuat grup atau Admin aktif yang dapat menghapus grup.',
    deleteGroupFailed: 'Gagal menghapus grup.',
    deleteContactFailed: 'Gagal menghapus kontak.',
    callDisabledGroup:
      'Panggilan suara & video hanya tersedia untuk obrolan privat 1-on-1',
    callDisabledOffline: 'Panggilan tidak tersedia saat perangkat sedang offline',
    callDisabledBusy: 'Sedang ada panggilan lain yang berlangsung',
    callDisabledPeerInactive:
      'Lawan bicara tidak aktif atau belum tersedia untuk panggilan',
    callStartFailed: 'Gagal memulai panggilan.',
    callAcceptFailed: 'Gagal menerima panggilan masuk.',
    cameraSwitchFailed: 'Tidak dapat mengganti kamera.',
    statusReplyPrefix: (summary, reply) =>
      `[Membalas Status: "${summary}"]\n${reply}`,
    deleteGroupTitle: (title) => `Hapus Grup "${title}"?`,
    deleteGroupDesc:
      'Grup ini beserta seluruh pesan dan riwayat obrolan di dalamnya akan dihapus permanen.',
    deleteGroupConfirm: 'Ya, Hapus Grup',
    deleteContactTitle: (name) => `Hapus Kontak "${name}"?`,
    deleteContactDesc:
      'Kontak ini beserta obrolan langsungnya akan dihapus dari daftar kontak dan percakapan Anda.',
    deleteContactConfirm: 'Ya, Hapus Kontak',
    resetCacheTitle: 'Reset Cache Percakapan Lokal?',
    resetCacheDesc:
      'Cache pesan lokal akan dikembalikan ke data awal SMessaging. Profil dan sesi akun Anda tetap aktif.',
    resetCacheConfirm: 'Ya, Reset Cache',
    logoutTitle: 'Keluar dari Akun SMessaging?',
    logoutDesc:
      'Sesi autentikasi saat ini akan diakhiri dan sambungan real-time akan diputus. Anda dapat masuk kembali kapan saja.',
    logoutConfirm: 'Keluar Akun',
  },
  phoneSync: {
    notSupported:
      'Sinkronisasi buku telepon otomatis tersedia di aplikasi Android APK SMessaging. Di browser web, gunakan menu Tambah Kontak atau cari dari Direktori SMessaging.',
    permissionDenied:
      'Izin akses Kontak perangkat ditolak. Aktifkan izin Kontak di Pengaturan Android untuk menyinkronkan buku telepon.',
    emptyBook: 'Buku telepon perangkat tidak memiliki kontak.',
    noPhoneNumbers: 'Tidak ada kontak dengan nomor telepon valid di buku telepon Anda.',
    noMatchesFound: (total) =>
      `Dipindai ${total} kontak dari buku telepon; belum ada yang cocok dengan pengguna terdaftar SMessaging.`,
    successResult: (saved, matched) =>
      `Sinkronisasi selesai: ${saved} kontak baru disimpan (${matched} pengguna SMessaging ditemukan).`,
    syncFailed: 'Gagal membaca buku telepon perangkat.',
  },
};

const EN_TRANSLATIONS: AppTranslations = {
  common: {
    appName: 'SMessaging',
    companyName: 'PT Media Samudera Kepri',
    close: 'Close',
    cancel: 'Cancel',
    save: 'Save',
    saving: 'Saving...',
    delete: 'Delete',
    deleting: 'Deleting...',
    back: 'Back',
    retry: 'Retry',
    online: 'Online',
    offline: 'Offline',
    you: 'You',
    member: 'Member',
    admin: 'Admin',
    group: 'Group',
    privateChat: 'Private Chat',
    searchPlaceholder: 'Search...',
    loading: 'Loading...',
    copied: 'Copied',
    copy: 'Copy',
    reset: 'Reset',
    openChat: 'Open Chat',
    voiceCall: 'Voice Call',
    videoCall: 'Video Call',
    verifiedMember: 'Verified Member',
    smessagingMember: 'SMessaging Member',
    smessagingContact: 'SMessaging Contact',
    noResults: 'No results',
    send: 'Send',
  },
  splash: {
    tagline: 'Connecting your voice & messages...',
    ariaLabel: 'Loading SMessaging',
  },
  nav: {
    mainNavLabel: 'Main Navigation',
    chats: 'Chats',
    contacts: 'Contacts',
    calls: 'Calls',
    updates: 'Updates',
    features: 'Features',
  },
  chats: {
    searchPlaceholder: 'Search SMessaging...',
    searchLabel: 'Search chats or messages',
    clearSearch: 'Clear search',
    filterLabel: 'Filter conversation list',
    filterAll: 'All',
    filterUnread: 'Unread',
    filterGroups: 'Groups',
    sponsorPillAd: 'Ad',
    sponsorPillLabel: 'Sponsor Info',
    sponsorPillAria: 'View SMessaging Sponsor Info',
    typing: 'Typing...',
    typingWithName: (name) => `${name} is typing...`,
    emptySearch: 'No chats match your search.',
    emptyList: 'No conversations yet. Start a new chat now.',
    noMessagesYet: 'No messages yet',
    newChatAria: 'Start new chat',
    newChatTitle: 'New Chat',
    unreadBadge: (count) => `${count} unread`,
  },
  sponsor: {
    adBadge: 'Ad · Sponsored',
    partnerPromotion: 'Partner Promotion',
    title: 'Official SMessaging Partner Promotion',
    description:
      'Discover trusted connectivity and digital solutions from verified partners of PT Media Samudera Kepri.',
    verifiedPartner: 'Verified Partner',
    infoButton: 'Sponsor Info',
    infoButtonAria: 'Open SMessaging sponsor information',
    modalTitle: 'Sponsor Info',
    modalSubtitle: 'Ad Transparency & Official SMessaging Partners',
    modalBadge: 'Verified Sponsor',
    modalHeadline: 'Official SMessaging Partnerships & Promotions',
    modalBody1:
      'Sponsor slots in SMessaging feature verified partner promotions to help keep core messaging and calls free and reliable.',
    modalBody2:
      'PT Media Samudera Kepri never shares your private messages, contacts, or call history with advertisers.',
    modalPublisherLabel: 'Publisher: PT Media Samudera Kepri',
    modalTransparencyTitle: 'Ad Privacy Commitment',
    modalTransparencyBody:
      'Sponsored content stays separated from private chat rooms and follows the SMessaging Privacy Policy and safe ad standards.',
    modalOpenPolicy: 'Read Privacy Policy & Terms',
  },
  admob: {
    adBadge: 'Ad',
    sponsoredLabel: 'Sponsored',
    defaultCta: 'Learn More',
    openAdAria: (label) => `Open ad ${label}`,
  },
  contacts: {
    title: 'Contacts',
    countSubtitle: (count) => `${count} saved ${count === 1 ? 'contact' : 'contacts'}`,
    syncButton: 'Sync',
    syncingButton: 'Syncing...',
    addButton: 'Add',
    searchPlaceholder: 'Search SMessaging contacts...',
    searchLabel: 'Search contacts',
    clearSearch: 'Clear contact search',
    dismissNotice: 'Dismiss notice',
    emptySearch: 'No contacts found matching that keyword.',
    emptyList: 'No saved contacts yet.',
    emptyHint: 'Add friends by phone number or sync your device address book.',
    noNumber: 'No number linked yet',
    originalNamePrefix: (name) => `Original name: ${name}`,
    registeredLabel: 'Registered on SMessaging',
    localLabel: 'Local contact',
    syncModalTitle: 'Phone Contacts Sync Results',
    syncModalFound: (count) => `${count} users found from your phone book:`,
    syncModalEmpty:
      'None of your phone contacts are registered on SMessaging yet.',
    chatActionAria: (name) => `Open chat with ${name}`,
    editActionAria: (name) => `Edit contact name for ${name}`,
    callActionAria: (name) => `Call ${name}`,
    deleteActionAria: (name) => `Delete contact ${name}`,
    saveNameTitle: 'Save / Edit Contact Name',
    nameLabel: 'Save as name',
    namePlaceholder: 'Example: Alex (Harbor Team)',
    nameRequired: 'Contact name cannot be empty.',
    nameSaveFailed: 'Failed to save contact changes.',
  },
  calls: {
    title: 'Calls',
    subtitle: 'Voice, video, schedule & speed dial',
    newCallButton: 'New Call',
    subTabListLabel: 'Call sub-tabs',
    tabPhone: 'Phone',
    tabSchedule: 'Schedule',
    tabKeypad: 'Keypad',
    tabFavorites: 'Favorites',
    searchPlaceholder: 'Search call history...',
    searchLabel: 'Search call history',
    clearHistoryButton: 'Clear Local History',
    emptyHistory: 'No call history yet.',
    emptyHistoryHint: 'Tap a phone icon or "New Call" to reach a contact.',
    statusOutgoing: 'Outgoing',
    statusIncoming: 'Incoming',
    statusMissed: 'Missed',
    statusRejected: 'Declined',
    typeVideo: 'Video',
    typeAudio: 'Voice',
    durationMinutes: (mins, secs) => `${mins} min ${secs} sec`,
    durationSeconds: (secs) => `${secs} sec`,
    durationSecondsShort: (secs) => `${secs}s`,
    scheduleBannerTitle: 'Personal Call Schedule',
    scheduleBannerBody:
      'Keep track of upcoming calls so you can connect with your contacts right on time.',
    addScheduleButton: 'Add Schedule',
    emptySchedule: 'No scheduled calls yet.',
    scheduleDue: 'Time to Call',
    scheduleUpcoming: 'Scheduled',
    startCallNow: 'Start Call Now',
    deleteScheduleAria: (title) => `Delete schedule ${title}`,
    keypadPlaceholder: 'Enter phone number...',
    keypadDeleteAria: 'Delete last digit',
    keypadNotMatched: (digits) => `Number ${digits} does not match any registered contact yet.`,
    keypadMatchedBadge: 'Registered SMessaging User',
    keypadHint: 'Enter at least 6 digits to call or save as a contact.',
    keypadVoiceBtn: 'Voice Call',
    keypadVideoBtn: 'Video Call',
    keypadSaveContactBtn: 'Save to Contacts',
    favoritesHeader: (count) => `${count} speed-dial ${count === 1 ? 'contact' : 'contacts'}`,
    manageFavoritesBtn: 'Manage Favorites',
    emptyFavorites: 'No favorite contacts yet.',
    emptyFavoritesHint: 'Pick frequently called contacts for one-tap access.',
    removeFavoriteAria: (name) => `Remove ${name} from favorites`,
    newCallModalTitle: 'Select Contact to Call',
    noCallableContacts: 'No contacts available to call yet.',
    addNewContactBtn: 'Add New Contact',
    scheduleModalTitle: 'Schedule a Call',
    scheduleTopicLabel: 'Call Title / Topic',
    scheduleTopicPlaceholder: 'Example: Daily Team Sync',
    schedulePeerLabel: 'Select Contact',
    scheduleEmptyPeers:
      'No saved contacts yet. Please add a contact before scheduling a call.',
    scheduleDateTimeLabel: 'Date & Time',
    scheduleTypeLabel: 'Call Type',
    scheduleVoiceOption: 'Voice Call',
    scheduleVideoOption: 'Video Call',
    scheduleSaveBtn: 'Save Schedule',
    favoritesModalTitle: 'Manage Favorite Contacts',
    voiceCallToAria: (name) => `Voice call to ${name}`,
    videoCallToAria: (name) => `Video call to ${name}`,
    defaultCallTopic: 'Scheduled Call',
    minDigitsError: 'Please enter at least 6 digits first.',
    saveContactPromptName: 'Call Contact',
  },
  status: {
    title: 'Updates',
    subtitle: 'Status updates disappear after 24 hours',
    createButton: 'Create',
    myStatusCardLabel: 'My Status',
    emptyMyStatus: 'Tap to create a new status',
    statusCountMeta: (count, timeLabel) => `${count} ${count === 1 ? 'update' : 'updates'} · ${timeLabel}`,
    addAria: 'Create new status update',
    sectionUnseen: 'Recent Updates',
    sectionViewed: 'Viewed Updates',
    emptyFeed: 'No status updates from your contacts yet.',
    emptyFeedHint: 'Text or photo updates stay visible for 24 hours.',
    privacyFooter: 'Status updates are shared securely with your connections.',
    remainingHours: (hours) => `${hours}h left`,
    remainingMinutes: (mins) => `${mins}m left`,
    composerTitle: 'Create 24h Status',
    modeText: 'Text',
    modePhoto: 'Photo',
    modeCamera: 'Camera',
    bgColorLabel: 'Background Color',
    textPlaceholder: 'Share an update today...',
    pickFromGallery: 'Choose Photo from Gallery',
    chooseAnotherPhoto: 'Choose Another Photo',
    openCameraBtn: 'Open Camera',
    capturePhotoBtn: 'Take Photo',
    retakePhotoBtn: 'Retake Photo',
    captionPlaceholder: 'Add a caption (optional)...',
    publishTextBtn: 'Publish Status',
    publishPhotoBtn: 'Publish Photo Status',
    publishingBtn: 'Publishing...',
    emptyTextError: 'Please write your status text first.',
    emptyPhotoError: 'Please choose or take a photo first.',
    publishFailedError: 'Failed to publish status. Please check your internet connection.',
    viewerCount: (count) => `Viewed ${count}`,
    deleteStatusAria: 'Delete this status',
    prevStatusAria: 'Previous status',
    nextStatusAria: 'Next status',
    replySentNotice: 'Status reply sent to chat!',
    replyPlaceholder: (name) => `Reply to ${name}'s status...`,
    sendReplyAria: 'Send status reply',
    cameraUnsupportedError: 'Camera capture is not supported in this browser.',
    cameraPermissionError: 'Camera permission denied or currently in use by another app.',
    sampleStatus1: 'Ready to connect with colleagues and friends today via SMessaging.',
    sampleStatus2: 'Quick text status updates stay visible for a full 24 hours.',
    announcementSectionTitle: 'Official SMessaging Announcements',
    announcementOfficialBadge: 'Official',
    announcementTypeWarning: 'Notice',
    announcementTypeRelease: 'New Release',
  },
  features: {
    title: 'Features',
    subtitle: 'SMessaging services & quick tools',
    settingsShortcutAria: 'Open App Settings',
    profileFallbackBio: 'Ready to connect on SMessaging',
    profileButton: 'Profile',
    broadcastTitle: 'Broadcast',
    broadcastDesc: 'Send a message or announcement to multiple contacts at once',
    qrTitle: 'My Profile Link & QR Code',
    qrDesc: 'Share your link or QR code to connect globally',
    mediaTitle: 'Samudera Kepri News & TV',
    mediaDesc: 'Read latest news & watch Samudera Kepri live',
    settingsTitle: 'App Settings',
    settingsDesc: 'Notifications, privacy, language, Google Drive backup, help & account',
    shareTitle: 'Share SMessaging App',
    shareDesc: 'Invite friends & colleagues to join SMessaging',
    shareCopiedToast: 'SMessaging link copied to clipboard!',
    shareInviteText:
      'Let’s connect on SMessaging — the official chat, voice, and video call app by PT Media Samudera Kepri:',
    shareInviteTitle: 'SMessaging — Global Connection',
    broadcastModal: {
      title: 'Broadcast Message',
      subtitle: 'Send a message or announcement privately to multiple contacts at once',
      searchPlaceholder: 'Search contacts...',
      selectAll: 'Select All',
      clearSelection: 'Clear',
      selectedCount: (count) =>
        `${count} ${count === 1 ? 'contact' : 'contacts'} selected`,
      emptyContacts: 'No contacts available to receive broadcasts yet.',
      messageLabel: 'Broadcast Message',
      messagePlaceholder: 'Write a message or announcement to send...',
      sending: 'Sending...',
      sendCta: (count) =>
        count > 0 ? `Send to ${count} ${count === 1 ? 'Contact' : 'Contacts'}` : 'Send Broadcast',
      successToast: (count) =>
        `Broadcast sent to ${count} ${count === 1 ? 'contact' : 'contacts'}.`,
      errorToast: 'Failed to send broadcast. Please try again.',
      closeAria: 'Close broadcast modal',
    },
    qrModal: {
      title: 'My Profile Link & QR Code',
      subtitle: 'Scan the QR code or share the official link to connect on SMessaging.',
      scanHint: 'Scan with your phone camera to open SMessaging',
      linkLabel: 'Official SMessaging Link',
      copyButton: 'Copy Link',
      copiedButton: 'Copied',
      shareButton: 'Share',
      closeAria: 'Close QR code modal',
    },
    mediaModal: {
      title: 'Samudera Kepri News & TV',
      subtitle: 'Access the official news portal and video broadcasts from Samudera Kepri.',
      portalTitle: 'Samudera Kepri News Portal',
      portalDesc: 'Latest Riau Islands, national news & public updates',
      tvTitle: 'Samudera Kepri TV',
      tvDesc: 'Watch news coverage, reports & official video broadcasts',
      closeAria: 'Close news and TV modal',
    },
  },
  chatRoom: {
    emptyTitle: 'SMessaging — Ready to Connect',
    emptyDescription:
      'Select a conversation on the left to exchange messages, photos, and real-time voice or video calls.',
    backToListAria: 'Back to chat list',
    editContactName: 'Edit contact name',
    manageGroupTitle: 'Manage group & members',
    contactDetailsTitle: 'View contact details',
    groupOnlineStatus: (members, online) => `${members} members · ${online} online`,
    voiceCallTitle: 'Voice Call',
    videoCallTitle: 'Video Call',
    moreOptionsAria: 'More chat options',
    deleteContactMenu: 'Delete Contact & Chat',
    deleteGroupMenu: 'Delete Group Permanently',
    connectionReady: 'Real-time connection ready',
    connectionOffline: 'You are offline. New messages will send automatically once back online.',
    connectionReconnecting: 'Reconnecting real-time service...',
    loadingMessages: 'Loading conversation history...',
    emptyThreadMessages: 'No messages here yet. Say hello to start the conversation!',
    replyFallbackPhoto: 'Photo',
    replyFallbackFile: 'File',
    replyingTo: (name) => `Replying to ${name}`,
    cancelReplyAria: 'Cancel reply',
    unknownContact: 'Contact',
    typingIndicatorSingle: (name) => `${name} is typing`,
  },
  bubble: {
    replyToSender: (name) => `Reply to ${name}`,
    reactAria: 'React with emoji',
    forwardAria: 'Forward message',
    forwardTitle: 'Forward / Share message',
    replyAria: 'Reply to message',
    replyTitle: 'Reply to message',
    deleteAria: 'Delete message',
    deleteTitle: 'Delete message',
    saveToDevice: 'Save to device',
    saveSuccess: (fileName) => `Saved: ${fileName}`,
    saveFailed: 'Failed to save attachment to device.',
    saveImageAria: 'Save image to device',
    uploadingPercent: (pct) => `Uploading ${pct}%`,
    resend: 'Resend',
    openFileAria: (name) => `Open file ${name}`,
    saveFileAria: (name) => `Save file ${name}`,
    viewPhotoAria: (name) => `View photo ${name}`,
    downloadLabel: 'Download',
    openLabel: 'Open',
    savingLabel: 'Saving...',
    zipLabel: 'ZIP Archive',
    docLabel: 'Document',
    statusQueued: 'Waiting for network (queued)',
    statusSending: 'Sending...',
    statusSent: 'Sent',
    statusDelivered: 'Delivered',
    statusRead: 'Read',
    closeLightboxAria: 'Close media preview',
    downloadPhotoBtn: 'Save Photo',
    saveFileBtn: 'Save File to Device',
    filePreviewTitle: 'Document Preview',
    linkPreviewOpening: 'Open link',
    photoFallbackName: 'SMessaging Photo',
    fileFallbackName: 'Attachment',
  },
  composer: {
    attachPhotoAria: 'Send photo',
    attachPhotoTitle: 'Send Photo (JPG/PNG/WebP/GIF)',
    attachFileAria: 'Attach document or ZIP archive',
    attachFileTitle: 'Send File (.zip, .pdf, document)',
    placeholderPhoto: 'Add a photo caption...',
    placeholderFile: 'Add a file note...',
    placeholderDefault: 'Type a message...',
    inputAria: 'Type a message to send',
    sendAria: 'Send message',
    removeAttachmentAria: 'Remove attachment',
    uploadingWait: 'Processing attachment...',
    imageTooLargeOrCorrupt: 'Could not process image. Please check the file size and format.',
    fileUnsupported: 'Unsupported file format or file exceeds the size limit.',
    imageAttachmentLabel: 'Photo Attachment',
    fileAttachmentLabel: 'File Attachment',
  },
  shareModal: {
    title: 'Forward / Share Message',
    closeAria: 'Close share dialog',
    searchPlaceholder: 'Search chat or contact...',
    searchLabel: 'Search chat destination',
    sectionRecent: 'Recent Chats',
    sectionDirectory: 'SMessaging Member Directory',
    emptyResult: 'No matching destination found.',
    sending: 'Sending...',
    sent: 'Sent',
    send: 'Send',
    sharedLabel: (name) => `Forwarded to ${name}`,
    photoBadge: 'Photo Attachment',
    fileBadge: 'File Attachment',
  },
  manageModal: {
    groupTitle: 'Manage Group',
    contactTitle: 'Contact Details & Name',
    closeAria: 'Close management panel',
    groupDefaultName: 'SMessaging Group',
    groupSubtitle: (count) => `${count} group ${count === 1 ? 'member' : 'members'}`,
    editGroupNameLabel: 'Edit Group Name',
    groupNamePlaceholder: 'New group name...',
    saveGroupNameBtn: 'Save Group Name',
    groupMembersTitle: (count) => `Group Members (${count})`,
    deleteGroupBtn: 'Delete Group Permanently',
    groupOwnerLabel: 'Group Creator',
    groupMemberLabel: 'Member',
    groupEmptyMembers: 'Group member list is synced from the server.',
    contactSubtitleDefault: 'SMessaging Private Contact',
    originalAccountNameLabel: 'Original Account Name',
    saveNameAsLabel: 'Save as nickname',
    contactNamePlaceholder: 'Enter nickname...',
    contactNameHint:
      'Nicknames only change how this contact appears on your account.',
    resetDefaultNameBtn: 'Restore Original Name',
    saveNameBtn: 'Save Name',
    deleteContactBtn: 'Delete Contact & Chat',
    contactNameRequired: 'Contact name cannot be empty.',
    contactNameFailed: 'Failed to save contact name.',
    groupNameMinError: 'Group name must be at least 2 characters.',
    groupNameFailed: 'Failed to rename group.',
    statusOnline: 'Online',
    statusOffline: 'Offline',
  },
  newContactModal: {
    title: 'Add New Contact',
    subtitle: 'Save a user by phone number or from the directory',
    closeAria: 'Close add contact',
    tabQuick: 'By Phone Number',
    tabDirectory: 'Directory',
    phoneLabel: 'Phone Number',
    phonePlaceholder: '+6281234567890',
    nicknameLabel: 'Display / Nickname',
    nicknamePlaceholder: 'Example: Alex (Main Office)',
    lookupFound: (name) => `Registered user found: ${name}`,
    lookupNotFound:
      'Number not yet registered on Cloud; contact will be saved locally.',
    saveButton: 'Save Contact',
    syncBannerTitle: 'Sync Address Book',
    syncBannerDesc:
      'Find friends from your phone contacts who are already on SMessaging.',
    syncButton: 'Sync',
    syncingButton: 'Scanning...',
    searchDirectoryPlaceholder: 'Search name or number in directory...',
    emptyDirectory: 'No other users in the directory right now.',
    savedBadge: 'Saved',
    addBtn: 'Save',
    phoneRequiredError: 'Please enter a valid phone number (at least 6 digits).',
    syncCloudUnavailable: 'Contact sync requires an active SMessaging Cloud connection.',
    savedCloudNotice: (name) => `Contact "${name}" saved to your account.`,
    savedLocalNotice: (name) => `Local contact "${name}" added.`,
    addError: 'Failed to save new contact.',
  },
  newDirectChat: {
    title: 'New Chat & Group',
    subtitle: 'Start a private chat or create a team group room',
    closeAria: 'Close new chat modal',
    modeDirect: 'Private Chat',
    modeGroup: 'Create Group',
    syncNotice: 'Member directory is synced in real time.',
    tabSaved: 'Saved Contacts',
    tabDiscover: 'All Members',
    searchPlaceholder: 'Search name or phone number...',
    searchLabel: 'Search contact or member',
    addContactBtn: 'Add Contact',
    openContactsTabBtn: 'Open Contacts Tab',
    emptySavedTitle: 'No saved contacts yet.',
    emptySavedHint: 'Save a contact first or browse the "All Members" tab.',
    emptyDiscoverTitle: 'No members found.',
    emptyDiscoverHint: 'Try a different keyword or check your connection.',
    sectionMatched: (count) => `Saved Contacts (${count})`,
    sectionDirectory: (count) => `SMessaging Directory (${count})`,
    saveNameBtn: 'Save Name',
    chatBtn: 'Chat',
    deleteContactAria: (name) => `Delete ${name} from contacts`,
    renameModalTitle: 'Save Contact Name',
    renameLabel: 'Display name on your device',
    renamePlaceholder: 'Enter contact name...',
    groupNameLabel: 'New Group Name',
    groupNamePlaceholder: 'Example: Operations Team',
    groupMembersLabel: (count) => `Select Group Members (${count} selected)`,
    groupNoUsers: 'No other members available to add to a group yet.',
    createGroupBtn: (count) => `Create Group (${count})`,
    creatingBtn: 'Creating Group...',
    groupMinMembersError: 'Select at least 1 member besides yourself.',
    groupTitleError: 'Group name must be at least 2 characters.',
    phoneNumberRequiredError: 'Phone number must be at least 6 digits.',
    contactNameRequiredError: 'Contact name cannot be empty.',
    contactNameSaveError: 'Failed to save contact name.',
    startChatError: 'Failed to open chat room.',
    createGroupError: 'Failed to create new group.',
    memberFallback: 'Member',
  },
  settings: {
    headerTitle: 'Profile & Settings',
    closeAria: 'Close profile and settings panel',
    profileFallbackBio: 'Ready to connect on SMessaging',
    editProfileAria: 'Edit Profile',
    saveProfileBtn: 'Save Changes',
    cancelEditBtn: 'Cancel',
    profileSavedNotice: 'Profile updated successfully.',
    nameMinError: 'Display name must be at least 2 characters.',
    displayNameLabel: 'Display Name',
    displayNamePlaceholder: 'Enter your name',
    bioLabel: 'Status / Short Bio',
    bioPlaceholder: 'Example: Available on SMessaging',
    roleAdmin: 'Admin Operator',
    roleMember: 'Verified Member',
    connectionLabel: 'Connection Status',
    connectionCloud: 'Firebase Cloud Active',
    connectionLocal: 'Local Simulation',
    phoneNotSet: 'No phone number linked',
    sectionAccount: 'Account & Security',
    accountSyncTitle: 'Account Sync',
    accountSyncSubtitle: 'Profile, contacts, & preferences sync automatically',
    privacyTitle: 'Privacy & Terms',
    privacySubtitle: 'Privacy policy and terms of service',
    securityTitle: 'Security & Licenses',
    securitySubtitle: 'Session security & open-source components',
    sectionNotifications: 'Notifications & Sound',
    notifTitle: 'Notifications & Ringtone',
    notifSubtitle: 'Incoming message alerts & call ringing',
    notifEnabledNote: 'Device notification permission is active.',
    notifDeniedNote:
      'Notification permission is blocked. Enable it in browser or device settings.',
    notifPromptNote:
      'Toggle on or grant permission to receive alerts in the background.',
    notifSwitchAria: 'Toggle notifications and sound',
    sectionOnlineStatus: 'Presence Privacy',
    onlineTitle: 'Show Online Status',
    onlineSubtitle: 'Let others see when you are active on SMessaging',
    onlineSwitchAria: 'Toggle online presence status',
    sectionStorage: 'Data & Storage',
    dataSaverTitle: 'Data Saver Mode',
    dataSaverSubtitle: 'Compress photos further & reduce video call bandwidth',
    dataSaverSwitchAria: 'Toggle data saver mode',
    resetCacheTitle: 'Reset Local Chat Cache',
    resetCacheSubtitle: 'Clear cached browser messages without signing out',
    sectionLanguage: 'Display & Language',
    languageTitle: 'App Language',
    languageSubtitle: 'Choose your preferred app interface language.',
    langIndonesian: 'Indonesia',
    langEnglish: 'English',
    sectionHelp: 'Help & About',
    helpTitle: 'Help Center & Feedback',
    helpSubtitle: 'Usage FAQ, report an issue, or share suggestions',
    aboutTitle: 'About SMessaging',
    aboutSubtitle: 'App version, official publisher & sponsor transparency',
    logoutBtn: 'Sign Out',
    logoutFooter: 'SMessaging · PT Media Samudera Kepri',
  },
  helpModals: {
    closeAria: 'Close info modal',
    tabs: {
      help: 'Help',
      feedback: 'Feedback',
      terms: 'Terms',
      policy: 'Privacy',
      licenses: 'Licenses',
      about: 'About',
      sponsor: 'Sponsor Info',
    },
    helpTitle: 'Help Center',
    helpSubtitle: 'Quick guide to using SMessaging',
    faqItems: [
      {
        q: 'How do I start a new chat or create a group?',
        a: 'Tap the + button on the Chats tab or go to Features > New Chat & Group, then select saved contacts or create a multi-member group.',
      },
      {
        q: 'Why does my message show a clock icon (queued)?',
        a: 'Your device is currently offline. Your message is safely queued and will send automatically as soon as your connection returns.',
      },
      {
        q: 'How do I place a voice or video call?',
        a: 'Open any 1-on-1 private chat and tap the Phone or Video Camera icon at the top right, or use the Calls tab at the bottom.',
      },
      {
        q: 'How do I rename a contact?',
        a: 'Open the Contacts tab and tap the pencil icon beside a contact. Custom nicknames only apply to your own account view.',
      },
    ],
    faqTitle: 'Frequently Asked Questions (FAQ)',
    supportContactTitle: 'Need more assistance?',
    supportContactBody:
      'Our support team at PT Media Samudera Kepri is ready to help with account issues, bugs, or feature ideas.',
    openFeedbackBtn: 'Send Report / Feedback',
    feedbackTitle: 'Send Feedback & Report',
    feedbackSubtitle: 'Report a technical issue or suggest a new feature',
    reportTypeLabel: 'Report Category',
    reportTypeBug: 'Report an Issue (Bug)',
    reportTypeSuggestion: 'Feature Suggestion',
    reportSubjectLabel: 'Short Subject',
    reportSubjectPlaceholder: 'Example: Call audio drops when switching networks',
    reportDetailLabel: 'Details / Feedback',
    reportDetailPlaceholder: 'Briefly describe the steps or your suggestion...',
    autoInfoPrefix: 'Auto info:',
    sendEmailBtn: 'Send via Official Email',
    copyReportBtn: 'Copy Report',
    copyReportAria: 'Copy this report',
    copiedReportNotice: 'Report text copied to clipboard.',
    openAboutBtn: 'View App Info',
    termsBadge: 'Terms of Service',
    policyBadge: 'Official Privacy Policy',
    termsHeadline: 'SMessaging Terms of Service',
    policyHeadline: 'User Data Protection & Privacy',
    licensesTitle: 'Open-Source Licenses',
    licensesSubtitle: 'Open-source libraries powering SMessaging',
    licensesSummaries: {
      React: 'Declarative UI library for web and hybrid interfaces.',
      'Tailwind CSS': 'Utility-first CSS framework for responsive layouts.',
      'Lucide React': 'Lightweight MIT-licensed vector icon library.',
      'Firebase JS SDK': 'Authentication, Cloud Firestore, and Realtime Database services.',
      'Capacitor': 'Cross-platform native runtime for Android and Web apps.',
      'Vite': 'Modern frontend bundler and fast development server.',
    },
    aboutTitle: 'About SMessaging',
    aboutSubtitle: 'Official Real-Time Messaging & Calling App',
    aboutVersionLabel: 'Release Version',
    aboutPublisherLabel: 'Official Publisher',
    aboutDesc:
      'SMessaging delivers instant messaging, secure file sharing, 24-hour status updates, and WebRTC voice & video calling to keep your community connected.',
    aboutViewTerms: 'Terms of Service',
    aboutViewPolicy: 'Privacy Policy',
    aboutViewLicenses: 'Open-Source Licenses',
    shareTitle: 'SMessaging User Report',
    reportFormatLabels: {
      title: 'SMessaging Feedback Report',
      typeBug: 'Bug / Issue',
      typeSuggestion: 'Feature Suggestion',
      typeLabel: 'Category',
      subjectLabel: 'Subject',
      senderLabel: 'Sender',
      uidLabel: 'Account ID',
      modeLabel: 'Connection Mode',
      detailLabel: 'Description',
      fallbackSubject: 'SMessaging App Report',
      fallbackDetail: '(No additional details provided)',
    },
  },
  callModal: {
    videoTypeLabel: 'Video Call',
    audioTypeLabel: 'Voice Call',
    endedTitle: 'Call Ended',
    errorTitle: 'Call Connection Issue',
    connectedTitle: 'Connected',
    connectingTitle: 'Connecting...',
    callingTitle: 'Calling...',
    ringingTitle: 'Ringing...',
    noAnswerTitle: 'No Answer',
    peerActiveStatus: 'Active',
    peerOfflineWaiting: 'User offline · Waiting to connect',
    incomingVideoSubtitle: 'Incoming SMessaging video call',
    incomingAudioSubtitle: 'Incoming SMessaging voice call',
    waitingPeerAudio: 'Waiting for contact to join...',
    waitingPeerVideo: 'Waiting for remote video...',
    remoteCameraOff: 'Remote camera is off',
    localVideoPreviewLabel: 'You',
    remoteBadgeSpeakerOn: 'Speaker On',
    remoteBadgeEarpiece: 'Earpiece',
    remoteBadgeMuted: 'Mic Muted',
    phaseEndedFallback: 'The call session has ended.',
    phaseErrorFallback: 'A WebRTC connection error occurred.',
    closeWindowBtn: 'Close Call Window',
    declineBtn: 'Decline',
    acceptBtn: 'Accept',
    muteOffAria: 'Mute microphone',
    muteOnAria: 'Unmute microphone',
    muteLabel: 'Mute',
    unmuteLabel: 'Unmute',
    micShortLabel: 'Mic',
    mutedShortLabel: 'Muted',
    speakerOnAria: 'Turn off speaker and switch to earpiece',
    speakerOffAria: 'Turn on speaker',
    speakerLabel: 'Speaker',
    speakerShortLabel: 'Speaker',
    earpieceLabel: 'Earpiece',
    cameraOffAria: 'Turn off camera',
    cameraOnAria: 'Turn on camera',
    cameraOnLabel: 'Camera Off',
    cameraOffLabel: 'Camera On',
    cameraShortLabel: 'Camera',
    switchCameraAria: 'Switch front or back camera',
    switchCameraLabel: 'Flip Camera',
    flipShortLabel: 'Flip',
    endCallAria: 'End call',
    endShortLabel: 'End',
  },
  confirmDialog: {
    defaultCancel: 'Cancel',
  },
  auth: {
    backToLanding: 'Back to Home Page',
    title: 'Sign in to SMessaging',
    subtitle: 'Access secure chats, voice & video calls, and synced contacts.',
    tabLogin: 'Sign In',
    tabRegister: 'Create Account',
    loginEmailLabel: 'Registered Email',
    loginEmailPlaceholder: 'name@email.com',
    passwordLabel: 'Password',
    loginPasswordPlaceholder: 'Enter your password',
    registerPasswordPlaceholder: 'At least 6 characters',
    fullNameLabel: 'Full Name',
    fullNamePlaceholder: 'Your full name',
    phoneLabel: 'Phone Number',
    phonePlaceholder: '+6281234567890',
    registerEmailLabel: 'Email Address',
    registerEmailPlaceholder: 'name@email.com',
    rememberNotice: 'Your sign-in session remains securely saved on this device.',
    pendingNotice:
      'New accounts activate immediately upon sign-up with a local device encryption key.',
    autoVerifiedNotice:
      'Sign up with your email and international phone number — your account activates immediately for encrypted messaging.',
    registrationClosedBanner:
      'New member registration is temporarily paused by the administrator. Please sign in if you already have an account.',
    orDivider: 'or',
    continueWithGoogle: 'Continue with Google',
    submittingGoogle: 'Connecting Google...',
    searchCountryPlaceholder: 'Search country or code (+62, +1, +65)...',
    customCountryCodeBtn: 'Enter Custom Country Code',
    customCountryCodePlaceholder: 'Example: +852',
    noCountryFound: 'No country found. Use the custom code button below.',
    termsPrefix: 'By continuing, you agree to the official SMessaging ',
    termsLink: 'Terms of Service',
    privacyBetween: ' and ',
    privacyLink: 'Privacy Policy',
    termsSuffix: '.',
    submitLogin: 'Sign In Now',
    submitRegister: 'Create SMessaging Account',
    submittingLogin: 'Verifying...',
    submittingRegister: 'Creating account...',
    errorFullNameMin: 'Full name must be at least 2 characters.',
    errorPhoneInvalid: 'Please enter a valid international phone number.',
    errorEmailInvalid: 'Invalid email address format.',
    errorPasswordMin: 'Password must be at least 6 characters.',
    errorLoginRequired: 'Please enter both email and password.',
    errorRegistrationClosed: 'New account registration is currently paused.',
    errorPreviewMode: 'Firebase configuration is not active in preview mode.',
    footerPublisher: 'Officially published by PT Media Samudera Kepri',
    copyright: '© 2026 PT Media Samudera Kepri. All rights reserved.',
  },
  pending: {
    badgeMaintenance: 'System Maintenance',
    badgeSuspended: 'Account Suspended',
    badgePending: 'Pending Approval',
    badgeEmailVerify: 'Email Verification',
    badgeCompletePhone: 'Complete Phone Number',
    titleMaintenance: 'SMessaging Under Maintenance',
    titleSuspended: 'Account Access Suspended',
    titlePending: 'Your Account Is Under Review',
    titleEmailVerify: 'Verify Your Email Address',
    titleCompletePhone: 'Complete Your Phone Number',
    descMaintenance:
      'We are performing scheduled maintenance to keep the service reliable. Please check back shortly.',
    descSuspended:
      'Your account is temporarily suspended by the administrator. Contact PT Media Samudera Kepri support for assistance.',
    descPending:
      'Your legacy account is still pending activation. Verify your email or tap Check Status Now to activate your access.',
    descEmailVerify: (email) =>
      `We sent a verification link to ${email}. Open your inbox or spam folder, click the link, then tap Check Again below.`,
    descCompletePhone:
      'To connect with contacts globally on SMessaging, enter your international phone number (E.164 format).',
    accountSummaryTitle: 'Account Details',
    accountNameLabel: 'Display Name',
    accountEmailLabel: 'Registered Email',
    accountStatusLabel: 'Current Status',
    statusSuspended: 'Suspended',
    statusPending: 'Pending Activation',
    statusEmailUnverified: 'Awaiting Email Verification',
    refreshBtn: 'Check Status Now',
    refreshingBtn: 'Checking...',
    checkEmailVerifiedBtn: "I've Verified / Check Again",
    checkingEmailVerifiedBtn: 'Checking Verification...',
    resendEmailBtn: 'Resend Verification Email',
    resendEmailCooldownBtn: (seconds) => `Resend (${seconds}s)`,
    resendEmailSuccess: 'A new verification email has been sent. Please check your inbox or spam folder.',
    emailStillUnverifiedNotice:
      'Your email is not verified yet. Please click the verification link in the email we sent.',
    emailVerifiedActiveNotice: 'Email verified! Preparing your account...',
    savePhoneBtn: 'Save Number & Continue',
    savingPhoneBtn: 'Saving...',
    logoutBtn: 'Sign Out',
  },
  app: {
    backExitToast: 'Press back again to exit',
    offlineBanner: (queuedCount) =>
      `Device internet connection lost.${queuedCount > 0 ? ` ${queuedCount} ${queuedCount === 1 ? 'message' : 'messages'} queued.` : ''}`,
    reconnectingBanner: 'Reconnecting...',
    closeNetworkNoticeAria: 'Dismiss connection notice',
    viewContactsBtn: 'View Contacts',
    closeContactNoticeAria: 'Dismiss contact notice',
    notifBannerAria: 'Enable notification and sound permissions',
    notifBannerText:
      'Enable notifications & ringtones so incoming messages and calls appear on your lock screen.',
    notifEnableBtn: 'Enable Notifications',
    notifDismissAria: 'Dismiss notification permission banner',
    queuedNeedInternet: 'Waiting for internet connection to upload file.',
    uploadFailedNotice: 'Failed to upload file to cloud. Tap Resend.',
    reselectFileNotice: 'Please re-select the file if the page was reloaded.',
    quotaExceededNotice:
      'Browser local storage is full. Delete old media messages or reset cache to keep saving changes.',
    messageUnsentNotice: 'Some messages could not be sent yet. Please check your connection.',
    reconnectingNotice:
      'Connection is reconnecting. Queued messages will send automatically once connected.',
    newMessageFallback: 'New message',
    groupMemberFallback: 'Group Member',
    sliveChatSubtitle: 'SLive · Chat Destination',
    sliveReadyLabel: 'Ready to message',
    sliveDefaultTitle: 'SLive Chat',
    groupSubtitle: 'SMessaging Group',
    groupStatusLabel: (members, online) => `${members} members · ${online} online`,
    groupWelcomeText: (title, count) => `Group "${title}" created with ${count} members.`,
    reselectBrokenSession:
      'Please re-select the file because the previous upload session was interrupted.',
    profileSavedLocalNotice: 'Profile saved locally; Firestore sync is pending.',
    syncPhoneRequireCloud:
      'Phone book sync to SMessaging servers requires an active Cloud-connected account.',
    groupDeleteRestrictedNotice:
      'Only the group creator or an active Admin can delete this group.',
    deleteGroupFailed: 'Failed to delete group.',
    deleteContactFailed: 'Failed to delete contact.',
    callDisabledGroup: 'Voice & video calls are only available for 1-on-1 private chats',
    callDisabledOffline: 'Calls are unavailable while the device is offline',
    callDisabledBusy: 'Another call is currently in progress',
    callDisabledPeerInactive: 'Contact is inactive or unavailable for calls right now',
    callStartFailed: 'Failed to start call.',
    callAcceptFailed: 'Failed to accept incoming call.',
    cameraSwitchFailed: 'Unable to switch camera.',
    statusReplyPrefix: (summary, reply) =>
      `[Replied to Status: "${summary}"]\n${reply}`,
    deleteGroupTitle: (title) => `Delete Group "${title}"?`,
    deleteGroupDesc:
      'This group and all messages inside it will be permanently deleted.',
    deleteGroupConfirm: 'Yes, Delete Group',
    deleteContactTitle: (name) => `Delete Contact "${name}"?`,
    deleteContactDesc:
      'This contact and its direct chat will be removed from your contacts and conversation list.',
    deleteContactConfirm: 'Yes, Delete Contact',
    resetCacheTitle: 'Reset Local Chat Cache?',
    resetCacheDesc:
      'Local cached messages will be restored to initial SMessaging state. Your profile and session remain active.',
    resetCacheConfirm: 'Yes, Reset Cache',
    logoutTitle: 'Sign Out of SMessaging?',
    logoutDesc:
      'Your current session will end and real-time connections will close. You can sign back in anytime.',
    logoutConfirm: 'Sign Out',
  },
  phoneSync: {
    notSupported:
      'Automatic phone book sync is available in the SMessaging Android app. On the web, use Add Contact or search the SMessaging Directory.',
    permissionDenied:
      'Device Contacts permission denied. Enable Contacts access in Android Settings to sync your phone book.',
    emptyBook: 'Your device address book has no contacts.',
    noPhoneNumbers: 'No contacts with a valid phone number were found in your phone book.',
    noMatchesFound: (total) =>
      `Scanned ${total} phone contacts; none matched registered SMessaging users yet.`,
    successResult: (saved, matched) =>
      `Sync complete: ${saved} new ${saved === 1 ? 'contact' : 'contacts'} saved (${matched} SMessaging users found).`,
    syncFailed: 'Failed to read device contacts.',
  },
};

export const TRANSLATIONS: Record<UiLanguage, AppTranslations> = {
  id: ID_TRANSLATIONS,
  en: EN_TRANSLATIONS,
};

export function getTranslation(lang: UiLanguage): AppTranslations {
  return lang === 'en' ? TRANSLATIONS.en : TRANSLATIONS.id;
}
