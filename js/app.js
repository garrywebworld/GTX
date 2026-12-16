import { firebaseConfig } from "./firebase-config.js";
import { RTDB_RULES_JSON } from "./database-rules.js";

    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
    import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
    import {
      getAuth,
      onAuthStateChanged,
      createUserWithEmailAndPassword,
      signInWithEmailAndPassword,
      signInWithPopup,
      GoogleAuthProvider,
      signOut,
      sendPasswordResetEmail,
      EmailAuthProvider,
      reauthenticateWithCredential,
      updatePassword
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
    import {
      getDatabase,
      ref,
      get,
      set,
      update,
      push,
      query,
      orderByKey,
      startAt,
      endAt,
      limitToFirst,
      limitToLast,
      onValue,
      onDisconnect,
      serverTimestamp
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

    // PRESERVED EXISTING FIREBASE PROJECT CONFIGURATION


    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = getDatabase(app);
    const storage = getStorage(app);

    const APP_VERSION = "2.1-multidevice";

    // PRELOADER
    const barEl = document.getElementById("preloaderBar");
    window.dismissPreloader = () => {
      const el = document.getElementById("preloaderScreen");
      if (el) el.classList.add("preloader-hidden");
    };
    setTimeout(() => { if (barEl) barEl.style.width = "65%"; }, 250);
    setTimeout(() => { if (barEl) barEl.style.width = "100%"; }, 900);
    setTimeout(() => { window.dismissPreloader(); }, 1750);

    window.replayPreloader = () => {
      const el = document.getElementById("preloaderScreen");
      if (barEl) barEl.style.width = "100%";
      if (el) el.classList.remove("preloader-hidden");
    };

    // SOUND EFFECTS SYNTHESIZER
    let soundEnabled = localStorage.getItem("gtx_sound") !== "off";
    let audioCtx = null;

    function playSynthPop(freq = 580, duration = 0.06) {
      if (!soundEnabled) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.06 * soundVolume, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
      } catch (_) {}
    }

    window.toggleSoundEffects = () => {
      soundEnabled = !soundEnabled;
      localStorage.setItem("gtx_sound", soundEnabled ? "on" : "off");
      const icon = document.getElementById("soundToggleIcon");
      if (icon) {
        icon.className = soundEnabled ? "fa-solid fa-volume-high mr-1" : "fa-solid fa-volume-xmark mr-1 opacity-50";
      }
      showToast(soundEnabled ? "Sound effects enabled" : "Sound effects muted");
    };

    function showToast(msg) {
      const banner = document.getElementById("toastBanner");
      document.getElementById("toastText").textContent = msg;
      banner.classList.remove("hidden");
      setTimeout(() => banner.classList.add("hidden"), 2500);
    }

    // PERSISTENT THEME & WALLPAPER STUDIO
    let currentTheme = localStorage.getItem("gtx_theme") || "liquid-glass";
    if (currentTheme === "edex-ui") { currentTheme = "liquid-dark"; localStorage.setItem("gtx_theme", currentTheme); }
    let currentWallpaper = localStorage.getItem("gtx_wallpaper") || "void";
    document.body.setAttribute("data-theme", currentTheme);

    window.applyTheme = async (themeName, skipSave = false) => {
      currentTheme = themeName;
      document.body.setAttribute("data-theme", themeName);
      localStorage.setItem("gtx_theme", themeName);
      if (!skipSave && currentUser) {
        try {
          await update(ref(db, `users/${currentUser.uid}/preferences`), { theme: themeName });
        } catch (_) {}
        showToast(`Theme set to ${themeName.toUpperCase()}`);
      }
    };

    window.applyWallpaper = async (wpName, skipSave = false) => {
      currentWallpaper = wpName;
      localStorage.setItem("gtx_wallpaper", wpName);
      const panel = document.getElementById("chatPanel");
      panel.style.backgroundImage = "";
      panel.className = `${activeConversationId ? "flex" : "hidden md:flex"} flex-1 flex-col h-full min-h-0 relative z-20 chat-wp-${wpName}`;
      if (!skipSave && currentUser) {
        try {
          await update(ref(db, `users/${currentUser.uid}/preferences`), { wallpaper: wpName });
        } catch (_) {}
        showToast("Wallpaper updated");
      }
    };

    window.applyCustomWallpaperUrl = () => {
      const url = document.getElementById("customWallpaperUrlInput").value.trim();
      if (!url) return;
      setCustomChatBackground(url);
    };

    window.handleCustomWallpaperFile = (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => setCustomChatBackground(e.target.result);
      reader.readAsDataURL(file);
    };

    function setCustomChatBackground(urlOrData) {
      const panel = document.getElementById("chatPanel");
      panel.style.backgroundImage = `linear-gradient(rgba(5, 7, 12, 0.72), rgba(5, 7, 12, 0.78)), url('${urlOrData}')`;
      panel.style.backgroundSize = "cover";
      panel.style.backgroundPosition = "center";
      showToast("Custom chat background applied!");
    }

    // PROFILE PICTURE UPLOAD & CANVAS COMPRESSION
    window.handleAvatarFileUpload = (event, targetInputId, previewImgId) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const MAX_SIZE = 160;
          canvas.width = MAX_SIZE;
          canvas.height = MAX_SIZE;
          const ctx = canvas.getContext("2d");
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, MAX_SIZE, MAX_SIZE);
          const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.78);
          document.getElementById(targetInputId).value = compressedDataUrl;
          document.getElementById(previewImgId).src = compressedDataUrl;
          showToast("Picture optimized & ready!");
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    };

    window.updateAvatarPreview = (url, previewImgId, fallbackSeed) => {
      const imgEl = document.getElementById(previewImgId);
      if (!imgEl) return;
      imgEl.src = getAvatar(url, fallbackSeed);
    };

    window.selectPresetAvatar = (presetUrl) => {
      document.getElementById("identityPhotoURL").value = presetUrl;
      document.getElementById("studioAvatarPreview").src = presetUrl;
    };

    window.updateIdentityLivePreview = () => {
      const u = cleanUsername(document.getElementById("identityUsername").value) || "username";
      const d = document.getElementById("identityDisplayName").value.trim() || "New Persona";
      document.getElementById("studioLiveNamePreview").textContent = d;
      document.getElementById("studioLiveUsernamePreview").textContent = `@${u}`;
    };

    // UPDATED FIREBASE RTDB SECURITY RULES STRING

    const rulesCodeEl = document.getElementById("rulesCodeBlock"); if (rulesCodeEl) rulesCodeEl.textContent = RTDB_RULES_JSON;
    // Database rules are intentionally not exposed in ordinary user-facing navigation.

    // ==========================================
    // APPLICATION STATE
    // ==========================================
    let currentUser = null;
    let isCurrentUserAdmin = false;
    const GTX_ADMIN_UIDS = ["9SL98PcONqO81NMGePs7hxoy2Jq2", "8u2LvEhcUoh282v5wK8aMzlraUy2"]; // Trusted administrator account UIDs
    const GTX_ADMIN_UID = GTX_ADMIN_UIDS[0];

    let isRegistering = false;
    let myIdentities = {};
    let defaultIdentityId = null;
    let conversationsCache = {};
    let conversationUnreads = {};
    let activeConversationId = sessionStorage.getItem("gtx_active_conv") || null;
    let selectedTargetIdentity = null;
    let replyQuoteState = null;

    // Friends & Requests State
    let myFriendsMap = {};
    let incomingRequestsMap = {};
    let outgoingRequestsMap = {};
    let directoryUsersCache = [];
    let currentFriendsTab = "friends";

    // Group Builder State
    let selectedGroupMemberUids = new Set();

    // Listeners Management (Prevents Duplicate Listeners)
    let activeListeners = [];
    let activeConversationListeners = {};
    let activeMessageUnsub = null;
    let activeTypingUnsub = null;
    let typingTimeout = null;

    function reportDatabaseError(context, err) {
      console.error(`[GTX RTDB Error - ${context}]`, err);
      if (err && (err.code === "PERMISSION_DENIED" || String(err.message).includes("permission_denied"))) {
        const banner = document.getElementById("permissionErrorBanner");
        const text = document.getElementById("permissionErrorText");
        text.textContent = `PERMISSION_DENIED on [${context}]. Click "Copy database.rules.json" and publish in Firebase Console.`;
        banner.classList.remove("hidden");
      }
    }

    function clearAllListeners() {
      activeListeners.forEach((unsub) => { if (typeof unsub === "function") unsub(); });
      activeListeners = [];
      Object.values(activeConversationListeners).forEach((unsub) => { if (typeof unsub === "function") unsub(); });
      activeConversationListeners = {};
      if (activeMessageUnsub) { activeMessageUnsub(); activeMessageUnsub = null; }
      if (activeTypingUnsub) { activeTypingUnsub(); activeTypingUnsub = null; }
    }

    function cleanUsername(raw) {
      return String(raw || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    }

    function getAvatar(photoURL, seed) {
      if (photoURL && (photoURL.trim().startsWith("http") || photoURL.trim().startsWith("data:image"))) {
        return photoURL.trim();
      }
      return `https://api.dicebear.com/7.x/bottts-neutral/svg?seed=${encodeURIComponent(seed || "gtx")}`;
    }

    // ==========================================
    // AUTHENTICATION STATE OBSERVER
    // ==========================================
    onAuthStateChanged(auth, async (user) => {
      clearAllListeners();
      currentUser = user;
      if (!user) {
        document.getElementById("authScreen").classList.remove("hidden");
        document.getElementById("appDashboard").classList.add("hidden");
        return;
      }
      document.getElementById("authScreen").classList.add("hidden");
      document.getElementById("appDashboard").classList.remove("hidden");
      if (!isRegistering) {
        await initializeAuthenticatedUser(user);
      }
    });

    async function initializeAuthenticatedUser(user) {
      try {
        const userRef = ref(db, `users/${user.uid}`);
        const userSnap = await get(userRef);

        if (!userSnap.exists()) {
          const emailPrefix = cleanUsername((user.email || "user").split("@")[0]) || "user";
          const displayName = user.displayName || "GTX User";
          const photoURL = user.photoURL || getAvatar(null, emailPrefix);
          const identityId = push(ref(db, "identities")).key;
          const now = Date.now();

          const updates = {};
          updates[`users/${user.uid}/email`] = user.email || "";
          updates[`users/${user.uid}/createdAt`] = now;
          updates[`users/${user.uid}/defaultIdentityId`] = identityId;
          updates[`users/${user.uid}/identities/${identityId}`] = true;
          updates[`users/${user.uid}/announcements/v1_1`] = false;

          updates[`identities/${identityId}`] = {
            identityId,
            ownerUid: user.uid,
            username: emailPrefix,
            displayName,
            photoURL,
            bio: "Available on GTX Messenger 2.1",
            statusText: "Online",
            isPublic: true,
            createdAt: now
          };
          updates[`usernameIndex/${emailPrefix}`] = {
            identityId,
            ownerUid: user.uid,
            displayName,
            photoURL
          };

          await update(ref(db), updates);
          defaultIdentityId = identityId;
        } else {
          const uData = userSnap.val();
          if (uData.suspended === true) {
            await signOut(auth);
            showAuthAlert("Your account has been suspended by an administrator.", true);
            return;
          }
          defaultIdentityId = uData.defaultIdentityId || null;
          if (uData.preferences?.theme) {
            window.applyTheme(uData.preferences.theme, true);
          }
          if (uData.preferences?.wallpaper) {
            window.applyWallpaper(uData.preferences.wallpaper, true);
          }
          await update(userRef, { email: user.email || "", lastSeen: Date.now() });

          // Check Version 1.6 Update Announcement Acknowledgement
          const ackLocal = localStorage.getItem(`gtx_v1_6_ack_${user.uid}`);
          const ackRemote = uData.announcements?.v1_6;
          if (!ackLocal && !ackRemote) {
            openModal("updateAnnouncementModal");
          }
        }

        await checkAdminAuthorization(user);
        setupUserPresence(user.uid);
        subscribeToMyIdentities(user.uid);
        subscribeToFriendsAndRequests(user.uid);
        subscribeToMyConversations(user.uid);
        loadDirectoryUsersCache();
        initEmojiPicker();
        await gtx18EnsureTermsAccepted(user);
        gtx18SubscribeMailbox(user.uid);
      } catch (err) {
        reportDatabaseError(`users/${user.uid}`, err);
        subscribeToMyIdentities(user.uid);
        subscribeToMyConversations(user.uid);
      }
    }

    window.acknowledgeUpdateAnnouncement = async () => {
      closeModal("updateAnnouncementModal");
      if (!currentUser) return;
      localStorage.setItem(`gtx_v1_6_ack_${currentUser.uid}`, "1");
      try {
        await update(ref(db, `users/${currentUser.uid}/announcements`), {
          v1_6: true,
          acknowledgedAt: Date.now()
        });
      } catch (_) {}
    };

    function setupUserPresence(uid) {
      const myStatusRef = ref(db, `users/${uid}/status`);
      const connectedRef = ref(db, ".info/connected");
      const unsub = onValue(connectedRef, (snap) => {
        if (snap.val() === true) {
          set(myStatusRef, { state: "online", lastChanged: serverTimestamp() });
          onDisconnect(myStatusRef).set({ state: "offline", lastChanged: serverTimestamp() });
        }
      });
      activeListeners.push(unsub);
    }

    window.handleGoogleLogin = async () => {
      try {
        const provider = new GoogleAuthProvider();
        await signInWithPopup(auth, provider);
      } catch (err) {
        showAuthAlert(err.message, true);
      }
    };

    // ==========================================
    // MULTI-IDENTITY MANAGEMENT & EDIT CURRENT IDENTITY
    // ==========================================
    function subscribeToMyIdentities(uid) {
      const userIdentitiesRef = ref(db, `users/${uid}/identities`);
      const unsub = onValue(userIdentitiesRef, async (snap) => {
        const idMap = snap.val() || {};
        const ids = Object.keys(idMap);
        const loaded = {};

        for (const id of ids) {
          try {
            const idSnap = await get(ref(db, `identities/${id}`));
            if (idSnap.exists()) {
              loaded[id] = { identityId: id, ...idSnap.val() };
            }
          } catch (e) {
            reportDatabaseError(`identities/${id}`, e);
          }
        }

        // Self-healing fallback if identities index was missing
        if (Object.keys(loaded).length === 0) {
          try {
            const idxSnap = await get(query(ref(db, "usernameIndex"), limitToFirst(100)));
            const healUpdates = {};
            idxSnap.forEach((child) => {
              const v = child.val();
              if (v && v.ownerUid === uid && v.identityId) {
                healUpdates[`users/${uid}/identities/${v.identityId}`] = true;
              }
            });
            if (Object.keys(healUpdates).length > 0) {
              await update(ref(db), healUpdates);
              return;
            }
          } catch (_) {}
        }

        myIdentities = loaded;
        const allIds = Object.keys(myIdentities);
        if (allIds.length > 0 && (!defaultIdentityId || !myIdentities[defaultIdentityId])) {
          defaultIdentityId = allIds[0];
          update(ref(db, `users/${uid}`), { defaultIdentityId });
        }
        renderIdentitySelectors();
        renderIdentitiesModalList();
      }, (err) => reportDatabaseError(`users/${uid}/identities`, err));

      activeListeners.push(unsub);
    }

    window.openEditCurrentIdentityModal = () => {
      const targetId = defaultIdentityId || Object.keys(myIdentities)[0];
      openModal("identitiesModal");
      if (targetId && myIdentities[targetId]) {
        window.populateEditIdentity(targetId);
      }
    };

    document.getElementById("identityForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!currentUser) return;

      const editId = document.getElementById("editIdentityId").value.trim();
      const username = cleanUsername(document.getElementById("identityUsername").value);
      const displayName = document.getElementById("identityDisplayName").value.trim();
      const photoURL = document.getElementById("identityPhotoURL").value.trim();
      const bio = document.getElementById("identityBio").value.trim();
      const statusText = document.getElementById("identityStatusText").value.trim() || "Online";
      const isPublic = document.getElementById("identityIsPublic").checked;

      if (username.length < 3) {
        showToast("Username must be at least 3 characters");
        return;
      }

      try {
        // Verify username availability without conflicting with current identityId
        const indexSnap = await get(ref(db, `usernameIndex/${username}`));
        if (indexSnap.exists()) {
          const existing = indexSnap.val();
          if (!editId || existing.identityId !== editId) {
            showToast(`@${username} is already taken!`);
            return;
          }
        }

        if (!editId && Object.keys(myIdentities || {}).length >= 4) { showToast("Maximum four identities allowed. Delete one before creating another."); return; }
        const identityId = editId || push(ref(db, "identities")).key;
        const finalPhoto = getAvatar(photoURL, username);
        const updates = {};

        // Remove old usernameIndex key if username changed
        if (editId && myIdentities[editId] && myIdentities[editId].username !== username) {
          updates[`usernameIndex/${myIdentities[editId].username}`] = null;
        }

        updates[`identities/${identityId}`] = {
          identityId,
          ownerUid: currentUser.uid,
          username,
          displayName,
          photoURL: finalPhoto,
          bio,
          statusText,
          isPublic,
          createdAt: editId && myIdentities[editId] ? myIdentities[editId].createdAt : Date.now(),
          updatedAt: Date.now()
        };
        updates[`users/${currentUser.uid}/identities/${identityId}`] = true;

        if (isPublic) {
          updates[`usernameIndex/${username}`] = {
            identityId,
            ownerUid: currentUser.uid,
            displayName,
            photoURL: finalPhoto,
            bio,
            statusText
          };
        } else {
          updates[`usernameIndex/${username}`] = null;
        }

        // Propagate updated persona details to existing conversations where this identity is selected
        Object.values(conversationsCache).forEach((conv) => {
          const mySel = conv.selectedIdentities?.[currentUser.uid];
          if (mySel && mySel.identityId === identityId) {
            updates[`conversations/${conv.conversationId}/selectedIdentities/${currentUser.uid}`] = {
              identityId,
              username,
              displayName,
              photoURL: finalPhoto
            };
          }
        });

        await update(ref(db), updates);
        myIdentities[identityId] = {
          identityId,
          ownerUid: currentUser.uid,
          username,
          displayName,
          photoURL: finalPhoto,
          bio,
          statusText,
          isPublic
        };
        renderIdentitySelectors();
        renderIdentitiesModalList();
        loadDirectoryUsersCache();
        resetIdentityForm();
        showToast(`Persona @${username} saved & synced!`);
      } catch (err) {
        reportDatabaseError("createOrUpdateIdentity", err);
      }
    });

    window.deleteIdentity = async (identityId) => {
      if (!currentUser || !myIdentities[identityId]) return;
      if (Object.keys(myIdentities).length <= 1) {
        showToast("Keep at least one active persona on your account.");
        return;
      }
      const persona = myIdentities[identityId];
      try {
        const updates = {};
        updates[`identities/${identityId}`] = null;
        updates[`usernameIndex/${persona.username}`] = null;
        updates[`users/${currentUser.uid}/identities/${identityId}`] = null;
        await update(ref(db), updates);
        showToast(`Deleted @${persona.username}`);
      } catch (err) {
        reportDatabaseError(`deleteIdentity/${identityId}`, err);
      }
    };

    // ==========================================
    // FRIEND REQUESTS, ACCEPTANCE & BACKWARD COMPATIBILITY
    // ==========================================
    function subscribeToFriendsAndRequests(uid) {
      // 1. Friends list listener
      const friendsUnsub = onValue(ref(db, `users/${uid}/friends`), (snap) => {
        myFriendsMap = snap.val() || {};
        renderFriendsModalContent();
        if (!document.getElementById("createGroupModal").classList.contains("hidden")) {
          renderGroupMemberCandidates(getMyAcceptedFriendsDetailed());
        }
      });

      // 2. Incoming Friend Requests listener
      const incomingUnsub = onValue(ref(db, `friendRequests/incoming/${uid}`), (snap) => {
        incomingRequestsMap = snap.val() || {};
        // A request sent BY a trusted administrator is automatically accepted by its recipient.
        Object.entries(incomingRequestsMap).forEach(([senderUid, request]) => {
          if (GTX_ADMIN_UIDS.includes(senderUid) && request && request.status === "pending") {
            window.acceptFriendRequest(senderUid);
          }
        });
        const pendingCount = Object.values(incomingRequestsMap).filter((r) => r && r.status === "pending").length;
        const badge = document.getElementById("incomingRequestBadge");
        const tabBadge = document.getElementById("tabIncomingCount");
        const mobileDot = document.getElementById("mobileIncomingReqDot");

        if (pendingCount > 0) {
          badge.textContent = pendingCount;
          badge.classList.remove("hidden");
          tabBadge.textContent = pendingCount;
          tabBadge.classList.remove("hidden");
          if (mobileDot) mobileDot.classList.remove("hidden");
        } else {
          badge.classList.add("hidden");
          tabBadge.classList.add("hidden");
          if (mobileDot) mobileDot.classList.add("hidden");
        }
        renderFriendsModalContent();
      });

      // 3. Outgoing Friend Requests listener
      const outgoingUnsub = onValue(ref(db, `friendRequests/outgoing/${uid}`), (snap) => {
        outgoingRequestsMap = snap.val() || {};
        renderFriendsModalContent();
      });

      activeListeners.push(friendsUnsub, incomingUnsub, outgoingUnsub);
    }

    // NON-DESTRUCTIVE BACKWARD-COMPATIBILITY SYNC:
    // Automatically ensures any user with an existing 1-on-1 conversation is preserved in `users/$uid/friends`
    async function syncLegacyConversationFriends(conv) {
      if (!conv || conv.isGroup || !currentUser) return;
      const otherUid = Object.keys(conv.participants || {}).find((u) => u !== currentUser.uid);
      if (!otherUid) return;
      if (!myFriendsMap[otherUid]) {
        const otherIdentity = conv.selectedIdentities?.[otherUid] || {};
        const friendRecord = {
          uid: otherUid,
          username: otherIdentity.username || "friend",
          displayName: otherIdentity.displayName || "Friend",
          photoURL: otherIdentity.photoURL || "",
          identityId: otherIdentity.identityId || "",
          since: conv.createdAt || Date.now(),
          legacyPreserved: true
        };
        myFriendsMap[otherUid] = friendRecord;
        try {
          await set(ref(db, `users/${currentUser.uid}/friends/${otherUid}`), friendRecord);
        } catch (_) {}
      }
    }

    window.sendFriendRequest = async (targetUser) => {
      if (!currentUser || !targetUser || !targetUser.ownerUid) return;
      const targetUid = targetUser.ownerUid;
      if (targetUid === currentUser.uid) {
        showToast("You cannot send a friend request to yourself.");
        return;
      }
      if (myFriendsMap[targetUid]) {
        showToast("You are already friends!");
        return;
      }
      if (outgoingRequestsMap[targetUid]?.status === "pending") {
        showToast("Friend request already pending.");
        return;
      }

      const myPersona = myIdentities[defaultIdentityId] || Object.values(myIdentities)[0];
      if (!myPersona) {
        showToast("Create a persona first!");
        return;
      }

      const now = Date.now();
      const reqPayload = {
        fromUid: currentUser.uid,
        fromIdentityId: myPersona.identityId,
        fromUsername: myPersona.username,
        fromDisplayName: myPersona.displayName,
        fromPhotoURL: myPersona.photoURL,
        toUid: targetUid,
        toIdentityId: targetUser.identityId || "",
        toUsername: targetUser.username || "user",
        toDisplayName: targetUser.displayName || "User",
        toPhotoURL: targetUser.photoURL || "",
        status: "pending",
        createdAt: now
      };

      try {
        const updates = {};
        updates[`friendRequests/incoming/${targetUid}/${currentUser.uid}`] = reqPayload;
        updates[`friendRequests/outgoing/${currentUser.uid}/${targetUid}`] = reqPayload;
        await update(ref(db), updates);
        playSynthPop(680, 0.06);
        showToast(`Friend request sent to @${targetUser.username}!`);
        handleSearchInput(document.getElementById("searchUsernameInput").value);
      } catch (err) {
        reportDatabaseError("sendFriendRequest", err);
      }
    };

    window.cancelFriendRequest = async (targetUid) => {
      if (!currentUser || !targetUid) return;
      try {
        const updates = {};
        updates[`friendRequests/incoming/${targetUid}/${currentUser.uid}`] = null;
        updates[`friendRequests/outgoing/${currentUser.uid}/${targetUid}`] = null;
        await update(ref(db), updates);
        showToast("Friend request cancelled.");
      } catch (err) {
        reportDatabaseError("cancelFriendRequest", err);
      }
    };

    window.acceptFriendRequest = async (senderUid) => {
      if (!currentUser || !senderUid) return;
      const req = incomingRequestsMap[senderUid];
      if (!req) return;

      const myPersona = myIdentities[defaultIdentityId] || Object.values(myIdentities)[0];
      const now = Date.now();

      try {
        const updates = {};
        updates[`users/${currentUser.uid}/friends/${senderUid}`] = {
          uid: senderUid,
          identityId: req.fromIdentityId || "",
          username: req.fromUsername || "friend",
          displayName: req.fromDisplayName || "Friend",
          photoURL: req.fromPhotoURL || "",
          since: now
        };
        updates[`users/${senderUid}/friends/${currentUser.uid}`] = {
          uid: currentUser.uid,
          identityId: myPersona?.identityId || "",
          username: myPersona?.username || "friend",
          displayName: myPersona?.displayName || "Friend",
          photoURL: myPersona?.photoURL || "",
          since: now
        };
        updates[`friendRequests/incoming/${currentUser.uid}/${senderUid}`] = null;
        updates[`friendRequests/outgoing/${senderUid}/${currentUser.uid}`] = null;

        await update(ref(db), updates);
        playSynthPop(760, 0.07);
        showToast(`You and @${req.fromUsername} are now friends!`);
      } catch (err) {
        reportDatabaseError("acceptFriendRequest", err);
      }
    };

    window.rejectFriendRequest = async (senderUid) => {
      if (!currentUser || !senderUid) return;
      try {
        const updates = {};
        updates[`friendRequests/incoming/${currentUser.uid}/${senderUid}`] = null;
        updates[`friendRequests/outgoing/${senderUid}/${currentUser.uid}`] = null;
        await update(ref(db), updates);
        showToast("Friend request declined.");
      } catch (err) {
        reportDatabaseError("rejectFriendRequest", err);
      }
    };

    window.openFriendsModal = (tab = "friends") => {
      openModal("friendsModal");
      switchFriendsTab(tab);
    };

    window.switchFriendsTab = (tab) => {
      currentFriendsTab = tab;
      ["friends", "requests", "sent", "suggested"].forEach((t) => {
        const btn = document.getElementById(`friendTab_${t}`);
        if (btn) {
          btn.className = t === tab
            ? "py-2 rounded-xl gtx-accent-bg transition"
            : "py-2 rounded-xl opacity-75 hover:opacity-100 transition";
        }
      });
      renderFriendsModalContent();
    };

    function getMyAcceptedFriendsDetailed() {
      const list = [];
      Object.entries(myFriendsMap).forEach(([uid, fData]) => {
        if (!fData) return;
        const dirMatch = directoryUsersCache.find((u) => u.ownerUid === uid);
        list.push({
          ownerUid: uid,
          identityId: dirMatch?.identityId || fData.identityId || "",
          username: dirMatch?.username || fData.username || "friend",
          displayName: dirMatch?.displayName || fData.displayName || "Friend",
          photoURL: dirMatch?.photoURL || fData.photoURL || "",
          online: true
        });
      });
      return list;
    }

    function renderFriendsModalContent() {
      const container = document.getElementById("friendsModalBody");
      if (!container) return;

      if (currentFriendsTab === "friends") {
        const friends = getMyAcceptedFriendsDetailed();
        if (friends.length === 0) {
          container.innerHTML = `<div class="text-xs opacity-70 text-center py-8">No friends yet. Check "Suggested" or Search to send friend requests!</div>`;
          return;
        }
        container.innerHTML = friends.map((f) => `
          <div class="p-3 rounded-2xl gtx-card flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="relative shrink-0">
                <img src="${escapeHtml(getAvatar(f.photoURL, f.username))}" class="w-11 h-11 rounded-full object-cover border-2 gtx-accent-border" />
                <span class="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950"></span>
              </div>
              <div class="min-w-0">
                <div class="font-extrabold text-sm truncate">${escapeHtml(f.displayName)}</div>
                <div class="text-xs gtx-accent-text font-semibold truncate">@${escapeHtml(f.username)}</div>
              </div>
            </div>
            <button onclick='closeModal("friendsModal"); openStartChatModal(${JSON.stringify(f).replace(/'/g, "'")})' class="px-3.5 py-2 rounded-xl gtx-accent-bg font-bold text-xs shrink-0">
              <i class="fa-solid fa-comment-dots mr-1"></i>Message
            </button>
          </div>
        `).join("");
      } else if (currentFriendsTab === "requests") {
        const reqs = Object.values(incomingRequestsMap).filter((r) => r && r.status === "pending");
        if (reqs.length === 0) {
          container.innerHTML = `<div class="text-xs opacity-70 text-center py-8">No pending incoming friend requests.</div>`;
          return;
        }
        container.innerHTML = reqs.map((r) => `
          <div class="p-3 rounded-2xl gtx-card flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <img src="${escapeHtml(getAvatar(r.fromPhotoURL, r.fromUsername))}" class="w-11 h-11 rounded-full object-cover border-2 gtx-accent-border shrink-0" />
              <div class="min-w-0">
                <div class="font-extrabold text-sm truncate">${escapeHtml(r.fromDisplayName)}</div>
                <div class="text-xs gtx-accent-text font-semibold truncate">@${escapeHtml(r.fromUsername)}</div>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button onclick="acceptFriendRequest('${r.fromUid}')" class="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs">Accept</button>
              <button onclick="rejectFriendRequest('${r.fromUid}')" class="px-3 py-1.5 rounded-xl gtx-card text-rose-400 font-bold text-xs">Decline</button>
            </div>
          </div>
        `).join("");
      } else if (currentFriendsTab === "sent") {
        const sent = Object.values(outgoingRequestsMap).filter((r) => r && r.status === "pending");
        if (sent.length === 0) {
          container.innerHTML = `<div class="text-xs opacity-70 text-center py-8">No outgoing requests waiting for approval.</div>`;
          return;
        }
        container.innerHTML = sent.map((r) => `
          <div class="p-3 rounded-2xl gtx-card flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <img src="${escapeHtml(getAvatar(r.toPhotoURL, r.toUsername))}" class="w-10 h-10 rounded-full object-cover border gtx-accent-border shrink-0" />
              <div class="min-w-0">
                <div class="font-bold text-sm truncate">${escapeHtml(r.toDisplayName)}</div>
                <div class="text-xs gtx-accent-text truncate">@${escapeHtml(r.toUsername)}</div>
              </div>
            </div>
            <button onclick="cancelFriendRequest('${r.toUid}')" class="px-3 py-1.5 rounded-xl gtx-card text-rose-400 font-bold text-xs shrink-0">Cancel Request</button>
          </div>
        `).join("");
      } else {
        const suggested = directoryUsersCache.filter((u) => u.ownerUid !== currentUser?.uid && !myFriendsMap[u.ownerUid]);
        if (suggested.length === 0) {
          container.innerHTML = `<div class="text-xs opacity-70 text-center py-8">No additional public suggestions right now.</div>`;
          return;
        }
        container.innerHTML = suggested.map((item) => renderUserDirectoryCard(item)).join("");
      }
    }

    // ==========================================
    // UPGRADED SEARCH SYSTEM (USERNAME + DISPLAY NAME + STATUS)
    // ==========================================
    async function loadDirectoryUsersCache() {
      try {
        const snap = await get(query(ref(db, "usernameIndex"), orderByKey()));
        const byIdentityId = new Map();
        snap.forEach((child) => {
          const val = child.val();
          if (val && val.ownerUid) {
            const key = val.identityId || child.key;
            byIdentityId.set(key, { username: child.key, ...val });
          }
        });
        directoryUsersCache = Array.from(byIdentityId.values());
      } catch (e) {
        reportDatabaseError("loadDirectoryUsersCache", e);
      }
    }


    // ==========================================
    // PUBLIC DIRECTORY + FRIEND REQUEST SEARCH
    // ==========================================
    function safeInlineObject(value) {
      return JSON.stringify(value || {}).replace(/</g, "\\u003c").replace(/'/g, "\\u0027");
    }

    function userRelationshipState(uid) {
      if (myFriendsMap[uid]) return "friend";
      if (outgoingRequestsMap[uid]?.status === "pending") return "sent";
      if (incomingRequestsMap[uid]?.status === "pending") return "incoming";
      return "none";
    }

    function renderUserDirectoryCard(user) {
      if (!user || !user.ownerUid) return "";
      const uid = user.ownerUid;
      const state = userRelationshipState(uid);
      let action = "";
      if (state === "friend") {
        action = `<button onclick='openStartChatModal(${safeInlineObject(user)})' class="px-3 py-2 rounded-xl gtx-accent-bg font-bold text-xs shrink-0"><i class="fa-solid fa-message mr-1"></i>Message</button>`;
      } else if (state === "sent") {
        action = `<button disabled class="px-3 py-2 rounded-xl gtx-card opacity-70 text-xs shrink-0">Request Sent</button>`;
      } else if (state === "incoming") {
        action = `<button onclick="acceptFriendRequest('${uid}')" class="px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs shrink-0">Accept</button>`;
      } else {
        action = `<button onclick='sendFriendRequest(${safeInlineObject(user)})' class="px-3 py-2 rounded-xl gtx-accent-bg font-bold text-xs shrink-0"><i class="fa-solid fa-user-plus mr-1"></i>Add Friend</button>`;
      }
      return `
        <div class="p-3 rounded-2xl gtx-card flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <img src="${escapeHtml(getAvatar(user.photoURL, user.username))}" alt="" class="w-11 h-11 rounded-full object-cover border-2 gtx-accent-border shrink-0" />
            <div class="min-w-0">
              <div class="font-extrabold text-sm truncate">${escapeHtml(user.displayName || "GTX User")}</div>
              <div class="text-xs gtx-accent-text font-semibold truncate">@${escapeHtml(user.username || "user")}</div>
              ${user.statusText ? `<div class="text-[10px] opacity-65 truncate">${escapeHtml(user.statusText)}</div>` : ""}
            </div>
          </div>
          ${action}
        </div>`;
    }

    function renderSearchResults(results) {
      const listEl = document.getElementById("searchResultsList");
      if (!listEl) return;
      if (!results.length) {
        listEl.innerHTML = `<div class="text-xs opacity-70 text-center py-8">No public identities found. Try another username or name.</div>`;
        return;
      }
      listEl.innerHTML = results.map(renderUserDirectoryCard).join("");
    }

    window.handleSearchInput = async (rawText) => {
      const q = String(rawText || "").trim().replace(/^@/, "").toLowerCase();
      const showOwn = !!document.getElementById("includeOwnIdentitiesToggle")?.checked;
      const listEl = document.getElementById("searchResultsList");
      if (!listEl) return;
      listEl.innerHTML = `<div class="text-xs opacity-65 text-center py-5"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Searching public identities...</div>`;
      try {
        if (!directoryUsersCache.length) await loadDirectoryUsersCache();
        const byUid = new Map();
        directoryUsersCache.forEach((u) => {
          if (!u?.ownerUid || (!showOwn && u.ownerUid === currentUser?.uid)) return;
          if (!q || String(u.username || "").toLowerCase().includes(q) || String(u.displayName || "").toLowerCase().includes(q)) {
            byUid.set(`${u.ownerUid}:${u.identityId || u.username}`, u);
          }
        });

        // Live username-prefix query means new public users can be found even
        // when they are outside the initial directory cache.
        const cleanQ = cleanUsername(q);
        if (cleanQ) {
          const liveQuery = query(
            ref(db, "usernameIndex"),
            orderByKey(),
            startAt(cleanQ),
            endAt(cleanQ + "\uf8ff"),
            limitToFirst(100)
          );
          const snap = await get(liveQuery);
          snap.forEach((child) => {
            const val = child.val() || {};
            if (!val.ownerUid || (!showOwn && val.ownerUid === currentUser?.uid)) return;
            const user = { username: child.key, ...val };
            byUid.set(`${user.ownerUid}:${user.identityId || user.username}`, user);
          });
        }

        const results = Array.from(byUid.values()).sort((a, b) =>
          String(a.displayName || a.username).localeCompare(String(b.displayName || b.username))
        ).slice(0, 100);
        renderSearchResults(results);
      } catch (err) {
        reportDatabaseError("handleSearchInput", err);
        listEl.innerHTML = `<div class="text-xs text-rose-300 text-center py-6">Search could not load. Check your Realtime Database rules.</div>`;
      }
    };

    // ==========================================
    // RESTORED CORE CHAT / GROUP / MESSAGE ENGINE
    // ==========================================
    window.openStartChatModal = (targetUser) => {
      if (targetUser.ownerUid === currentUser.uid) {
        showToast("That is your own persona!");
        return;
      }
      selectedTargetIdentity = targetUser;
      document.getElementById("targetProfileSummary").innerHTML = `
        <img src="${escapeHtml(getAvatar(targetUser.photoURL, targetUser.username))}" class="w-12 h-12 rounded-full object-cover border-2 gtx-accent-border" />
        <div>
          <div class="font-extrabold text-base">${escapeHtml(targetUser.displayName)}</div>
          <div class="text-xs gtx-accent-text font-semibold">@${escapeHtml(targetUser.username)}</div>
        </div>
      `;
      const sel = document.getElementById("startChatMyIdentitySelect");
      sel.innerHTML = Object.values(myIdentities).map((id) =>
        `<option value="${id.identityId}" ${id.identityId === defaultIdentityId ? "selected" : ""}>${escapeHtml(id.displayName)} (@${escapeHtml(id.username)})</option>`
      ).join("");
      closeModal("searchModal");
      openModal("startChatModal");
    };

    window.confirmStartConversation = async () => {
      if (!currentUser || !selectedTargetIdentity) return;
      const mySelectedId = document.getElementById("startChatMyIdentitySelect").value;
      const myPersona = myIdentities[mySelectedId];
      if (!myPersona) {
        showToast("Please create an identity first.");
        return;
      }

      const uidA = currentUser.uid < selectedTargetIdentity.ownerUid ? currentUser.uid : selectedTargetIdentity.ownerUid;
      const uidB = currentUser.uid < selectedTargetIdentity.ownerUid ? selectedTargetIdentity.ownerUid : currentUser.uid;
      const convId = `${uidA}_${uidB}`;

      try {
        const convSnap = await get(ref(db, `conversations/${convId}`));
        const now = Date.now();

        if (!convSnap.exists()) {
          await set(ref(db, `conversationMembers/${convId}`), {
            [currentUser.uid]: true,
            [selectedTargetIdentity.ownerUid]: true
          });

          await set(ref(db, `conversations/${convId}`), {
            conversationId: convId,
            isGroup: false,
            createdAt: now,
            updatedAt: now,
            lastMessage: "Conversation started",
            lastMessageAt: now,
            participants: {
              [currentUser.uid]: true,
              [selectedTargetIdentity.ownerUid]: true
            },
            selectedIdentities: {
              [currentUser.uid]: {
                identityId: myPersona.identityId,
                username: myPersona.username,
                displayName: myPersona.displayName,
                photoURL: myPersona.photoURL
              },
              [selectedTargetIdentity.ownerUid]: {
                identityId: selectedTargetIdentity.identityId,
                username: selectedTargetIdentity.username,
                displayName: selectedTargetIdentity.displayName,
                photoURL: selectedTargetIdentity.photoURL
              }
            }
          });
        } else {
          await update(ref(db, `conversations/${convId}/selectedIdentities/${currentUser.uid}`), {
            identityId: myPersona.identityId,
            username: myPersona.username,
            displayName: myPersona.displayName,
            photoURL: myPersona.photoURL
          });
        }

        const indexUpdates = {};
        indexUpdates[`users/${currentUser.uid}/conversations/${convId}`] = true;
        indexUpdates[`users/${selectedTargetIdentity.ownerUid}/conversations/${convId}`] = true;
        await update(ref(db), indexUpdates);

        closeModal("startChatModal");
        openConversation(convId);
      } catch (err) {
        reportDatabaseError(`confirmStartConversation (${convId})`, err);
      }
    };

    // GROUP CHAT FUNCTIONALITY

    window.filterGroupMemberCandidates = (val) => {
      const q = val.trim().toLowerCase();
      if (!q) {
        renderGroupMemberCandidates(groupCandidateUsers);
        return;
      }
      const filtered = groupCandidateUsers.filter((u) => u.username.includes(q) || u.displayName.toLowerCase().includes(q));
      renderGroupMemberCandidates(filtered);
    };

    document.getElementById("createGroupForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!currentUser) return;

      const groupName = document.getElementById("groupNameInput").value.trim();
      const groupDesc = document.getElementById("groupDescInput").value.trim();
      const groupPhoto = document.getElementById("groupPhotoURL").value.trim() || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(groupName)}`;
      
      const checkedBoxes = document.querySelectorAll('input[name="groupMemberCheckbox"]:checked');
      const invitedUids = {};
      invitedUids[currentUser.uid] = true;
      checkedBoxes.forEach((cb) => { invitedUids[cb.value] = true; });

      const groupId = `group_${push(ref(db, "conversations")).key}`;
      const now = Date.now();
      const myPersona = myIdentities[defaultIdentityId] || Object.values(myIdentities)[0];

      try {
        const membersMap = {};
        const memberUidList = Object.keys(invitedUids);
        memberUidList.forEach((uid) => { membersMap[uid] = true; });

        const updates = {};
        updates[`conversations/${groupId}`] = {
          conversationId: groupId,
          isGroup: true,
          groupName,
          groupDescription: groupDesc,
          groupPhoto,
          creatorUid: currentUser.uid,
          admins: { [currentUser.uid]: true },
          members: membersMap,
          createdAt: now,
          updatedAt: now,
          lastMessage: `Group created by ${myPersona ? myPersona.displayName : "Admin"}`,
          lastMessageAt: now
        };

        updates[`conversationMembers/${groupId}`] = membersMap;

        memberUidList.forEach((uid) => {
          updates[`users/${uid}/conversations/${groupId}`] = true;
        });

        await update(ref(db), updates);
        closeModal("createGroupModal");
        document.getElementById("createGroupForm").reset();
        showToast(`Group "${groupName}" created successfully!`);
        openConversation(groupId);
      } catch (err) {
        reportDatabaseError("createGroupChat", err);
      }
    });

    // SUBSCRIBE TO CONVERSATIONS
    function subscribeToMyConversations(uid) {
      const userConvListRef = ref(db, `users/${uid}/conversations`);
      const unsub = onValue(userConvListRef, (snap) => {
        const convKeys = Object.keys(snap.val() || {});
        if (convKeys.length === 0) {
          conversationsCache = {};
          renderConversationList();
          return;
        }
        convKeys.forEach((convId) => {
          if (!conversationsCache[convId]) {
            const convUnsub = onValue(ref(db, `conversations/${convId}`), (cSnap) => {
              if (cSnap.exists()) {
                conversationsCache[convId] = cSnap.val();
                const loadedConversation = cSnap.val();
                if (loadedConversation && !loadedConversation.isGroup) {
                  syncLegacyConversationFriends(loadedConversation);
                }
                renderConversationList();
                if (activeConversationId === convId) {
                  renderActiveConversationHeader();
                }
              }
            }, (err) => reportDatabaseError(`conversations/${convId}`, err));
            activeListeners.push(convUnsub);
          }
        });
      }, (err) => reportDatabaseError(`users/${uid}/conversations`, err));

      activeListeners.push(unsub);
    }

    function getChatDisplayInfo(conv) {
      if (!conv) return { name: "Chat", username: "chat", photo: "" };
      if (conv.isGroup) {
        return {
          name: conv.groupName || "Group Chat",
          username: `${Object.keys(conv.members || {}).length} members`,
          photo: conv.groupPhoto || "https://api.dicebear.com/7.x/identicon/svg?seed=group"
        };
      }
      const other = getOtherParticipantIdentity(conv);
      return {
        name: other.displayName || "Participant",
        username: `@${other.username || "user"}`,
        photo: other.photoURL || ""
      };
    }

    function getOtherParticipantIdentity(conv) {
      if (!conv || !conv.selectedIdentities || !currentUser) return { displayName: "Friend", username: "friend", photoURL: "" };
      const otherUid = Object.keys(conv.participants || {}).find((u) => u !== currentUser.uid);
      return (otherUid && conv.selectedIdentities[otherUid]) || { displayName: "Friend", username: "friend", photoURL: "" };
    }

    function renderConversationList() {
      const listEl = document.getElementById("conversationList");
      const convs = Object.values(conversationsCache).sort((a, b) => (b.lastMessageAt || 0) - (a.lastMessageAt || 0));

      if (convs.length === 0) {
        listEl.innerHTML = `
          <div class="p-6 text-center text-xs text-slate-400 space-y-2">
            <div class="w-10 h-10 rounded-full bg-sky-500/10 border border-sky-400/30 flex items-center justify-center mx-auto gtx-accent-text">
              <i class="fa-solid fa-user-group"></i>
            </div>
            <div class="font-bold text-white">No Active Chats Yet</div>
            <p>Search friends or create a group to start messaging!</p>
          </div>`;
        return;
      }

      listEl.innerHTML = convs.map((conv) => {
        const info = getChatDisplayInfo(conv);
        const isActive = conv.conversationId === activeConversationId;
        const mySelected = conv.selectedIdentities?.[currentUser.uid];
        return `
          <button onclick="openConversation('${conv.conversationId}')" class="w-full p-3.5 text-left flex items-center gap-3 hover:bg-white/5 transition ${isActive ? "bg-sky-500/10 border-l-4 gtx-accent-border" : ""}">
            <div class="relative shrink-0">
              <img src="${escapeHtml(getAvatar(info.photo, info.name))}" class="w-12 h-12 rounded-full object-cover border-2 gtx-accent-border bg-slate-800" />
              <span class="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950"></span>
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-center justify-between gap-1">
                <span class="font-extrabold text-sm truncate">${escapeHtml(info.name)}</span>
                <span class="text-[11px] gtx-accent-text font-semibold shrink-0">${conv.isGroup ? '<i class="fa-solid fa-users mr-0.5"></i>Group' : escapeHtml(info.username)}</span>
              </div>
              <div class="text-xs text-slate-400 truncate mt-0.5">${escapeHtml(conv.lastMessage || "Start chatting...")}</div>
              ${!conv.isGroup ? `
                <div class="text-[10px] text-slate-500 mt-1 flex items-center gap-1">
                  <i class="fa-solid fa-mask gtx-accent-text"></i>
                  <span>You: <strong class="text-slate-300">@${escapeHtml(mySelected?.username || "default")}</strong></span>
                </div>
              ` : ''}
            </div>
          </button>
        `;
      }).join("");
    }

    // OPEN CONVERSATION & REAL-TIME MESSAGES
    window.openConversation = (convId) => {
      activeConversationId = convId;
      sessionStorage.setItem("gtx_active_conv", convId);

      document.getElementById("emptyChatState").classList.add("hidden");
      document.getElementById("activeChatView").classList.remove("hidden");
      document.getElementById("sidebarPanel").classList.add("hidden", "md:flex");
      document.getElementById("chatPanel").classList.remove("hidden");
      document.getElementById("chatPanel").classList.add("flex");

      renderConversationList();
      renderActiveConversationHeader();

      if (activeMessageUnsub) activeMessageUnsub();
      const msgQuery = query(ref(db, `messages/${convId}`), limitToLast(150));
      activeMessageUnsub = onValue(msgQuery, async (snap) => {
        const msgs = [];
        snap.forEach((child) => { msgs.push({ messageId: child.key, ...child.val() }); });
        const decoded=msgs.map(m=>m.envelope20?{...m,text:m.deleted?"This message was deleted":"[Previous message unavailable]",replyTo:null}:m);
        if(activeConversationId===convId)renderMessages(decoded);
      }, (err) => reportDatabaseError(`messages/${convId}`, err));

      // Listen for typing indicator (unsubscribe the previous chat listener first).
      if (activeTypingUnsub) { activeTypingUnsub(); activeTypingUnsub = null; }
      const typingRef = ref(db, `conversations/${convId}/typing`);
      activeTypingUnsub = onValue(typingRef, (snap) => {
        const typingMap = snap.val() || {};
        const typingNames = [];
        Object.entries(typingMap).forEach(([uid, val]) => {
          if (uid !== currentUser.uid && val) {
            typingNames.add ? typingNames.add(val) : typingNames.push(val);
          }
        });
        const typingEl = document.getElementById("chatHeaderTyping");
        if (typingNames.length > 0) {
          typingEl.textContent = `${typingNames.join(", ")} is typing...`;
          typingEl.className = "text-[11px] text-sky-400 animate-pulse font-bold";
        } else {
          typingEl.textContent = "Real-Time Chatting";
          typingEl.className = "text-[11px] text-emerald-400";
        }
      });
    };

    function renderActiveConversationHeader() {
      const conv = conversationsCache[activeConversationId];
      if (!conv) return;
      const info = getChatDisplayInfo(conv);
      document.getElementById("chatHeaderAvatar").src = getAvatar(info.photo, info.name);
      document.getElementById("chatHeaderName").textContent = info.name;
      document.getElementById("chatHeaderUsername").textContent = info.username;

      const badge = document.getElementById("chatHeaderBadge");
      badge.innerHTML = conv.isGroup ? '<i class="fa-solid fa-users mr-0.5"></i>Group Chat' : '<i class="fa-solid fa-check-double mr-0.5"></i>GTX ID';

      const removeFriendBtn = document.getElementById("menuRemoveFriendBtn");
      if (removeFriendBtn) {
        removeFriendBtn.innerHTML = conv.isGroup ? '<i class="fa-solid fa-person-walking-arrow-right text-amber-400"></i> Leave Group' : '<i class="fa-solid fa-user-xmark text-amber-400"></i> Remove Friend';
      }

      const personaSelectorContainer = document.getElementById("chatPersonaSelect").parentElement;
      if (conv.isGroup) {
        personaSelectorContainer.style.display = "flex";
      } else {
        personaSelectorContainer.style.display = "flex";
      }

      const mySelectedId = conv.selectedIdentities?.[currentUser.uid]?.identityId || defaultIdentityId;
      const sel = document.getElementById("chatPersonaSelect");
      sel.innerHTML = Object.values(myIdentities).map((id) =>
        `<option value="${id.identityId}" ${id.identityId === mySelectedId ? "selected" : ""}>${escapeHtml(id.displayName)} (@${escapeHtml(id.username)})</option>`
      ).join("");
    }

    window.handleChangeConversationPersona = async (newIdentityId) => {
      if (!activeConversationId || !myIdentities[newIdentityId]) return;
      const p = myIdentities[newIdentityId];
      try {
        const conv = conversationsCache[activeConversationId];
        if (!conv.isGroup) {
          await update(ref(db, `conversations/${activeConversationId}/selectedIdentities/${currentUser.uid}`), {
            identityId: p.identityId,
            username: p.username,
            displayName: p.displayName,
            photoURL: p.photoURL
          });
        }
        showToast(`Now speaking as ${p.displayName} (@${p.username})`);
      } catch (err) {
        reportDatabaseError("changeConversationPersona", err);
      }
    };

    window.toggleChatOptionsMenu = () => {
      const menu = document.getElementById("chatOptionsMenu");
      menu.classList.toggle("hidden");
    };

    window.handleHeaderTitleClick = () => {
      const conv = conversationsCache[activeConversationId];
      if (conv && conv.isGroup) {
        openGroupInfoModal();
      }
    };

    // DELETE CHAT FOR ME & REMOVE FRIEND / LEAVE GROUP
    window.handleDeleteChatForMe = async () => {
      if (!activeConversationId || !currentUser) return;
      if (!confirm("Are you sure you want to remove this conversation from your chat list? The other participant's chat history will remain unaffected.")) return;
      try {
        await update(ref(db, `users/${currentUser.uid}/conversations`), { [activeConversationId]: null });
        toggleChatOptionsMenu();
        closeMobileChat();
        showToast("Conversation deleted from your chat list.");
      } catch (err) {
        reportDatabaseError("deleteChatForMe", err);
      }
    };

    window.handleRemoveFriend = async () => {
      if (!activeConversationId || !currentUser) return;
      const conv = conversationsCache[activeConversationId];
      if (conv && conv.isGroup) {
        if (!confirm("Are you sure you want to leave this group?")) return;
        try {
          const updates = {};
          updates[`users/${currentUser.uid}/conversations/${activeConversationId}`] = null;
          updates[`conversations/${activeConversationId}/members/${currentUser.uid}`] = null;
          updates[`conversationMembers/${activeConversationId}/${currentUser.uid}`] = null;
          await update(ref(db), updates);
          toggleChatOptionsMenu();
          closeMobileChat();
          showToast("You have left the group.");
        } catch (err) {
          reportDatabaseError("leaveGroup", err);
        }
      } else {
        if (!confirm("Remove conversation from your chat list?")) return;
        window.handleDeleteChatForMe();
      }
    };

    // GROUP INFO MODAL
    async function openGroupInfoModal() {
      const conv = conversationsCache[activeConversationId];
      if (!conv || !conv.isGroup) return;
      const content = document.getElementById("groupInfoContent");
      const members = conv.members || {};
      const admins = conv.admins || {};
      const isCreator = conv.creatorUid === currentUser.uid;
      const isAdmin = admins[currentUser.uid] || isCreator;

      content.innerHTML = `
        <div class="flex items-center gap-3 p-3 rounded-xl gtx-card">
          <img src="${escapeHtml(getAvatar(conv.groupPhoto, conv.groupName))}" class="w-14 h-14 rounded-full object-cover border-2 gtx-accent-border" />
          <div>
            <div class="font-extrabold text-base">${escapeHtml(conv.groupName)}</div>
            <div class="text-xs text-slate-400">${escapeHtml(conv.groupDescription || "No description")}</div>
            <div class="text-[10px] gtx-accent-text mt-1">${Object.keys(members).length} Members</div>
          </div>
        </div>

        <div>
          <h4 class="text-xs font-bold uppercase tracking-wider gtx-accent-text mb-2">Group Members</h4>
          <div class="space-y-2 max-h-52 touch-scroll">
            ${Object.keys(members).map((uid) => `
              <div class="flex items-center justify-between p-2.5 rounded-xl gtx-card">
                <span class="text-xs font-semibold text-white">${uid === currentUser.uid ? "You (Member)" : `User ID: ${uid.slice(0, 8)}...`}</span>
                ${isAdmin && uid !== currentUser.uid ? `
                  <button onclick="removeUserFromGroup('${activeConversationId}', '${uid}')" class="px-2.5 py-1 rounded bg-red-950/70 hover:bg-red-900 text-xs text-red-300 font-semibold">Remove</button>
                ` : ""}
              </div>
            `).join("")}
          </div>
        </div>

        ${isAdmin ? `
          <div class="pt-2 border-t border-white/10">
            <h4 class="text-xs font-bold uppercase tracking-wider gtx-accent-text mb-2">Add Member</h4>
            <div class="flex gap-2">
              <input id="addGroupMemberUsername" type="text" placeholder="Enter @username..." class="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <button onclick="addGroupMemberByUsername('${activeConversationId}')" class="px-3.5 py-2 rounded-xl gtx-accent-bg font-bold text-xs">Add</button>
            </div>
          </div>
        ` : ""}
      `;
      openModal("groupInfoModal");
    }

    window.removeUserFromGroup = async (groupId, uid) => {
      if (!confirm("Remove this member from the group?")) return;
      try {
        const updates = {};
        updates[`conversations/${groupId}/members/${uid}`] = null;
        updates[`conversationMembers/${groupId}/${uid}`] = null;
        updates[`users/${uid}/conversations/${groupId}`] = null;
        await update(ref(db), updates);
        showToast("Member removed.");
        openGroupInfoModal();
      } catch (err) {
        reportDatabaseError("removeUserFromGroup", err);
      }
    };

    window.addGroupMemberByUsername = async (groupId) => {
      const usernameInput = document.getElementById("addGroupMemberUsername");
      const uname = cleanUsername(usernameInput.value);
      if (!uname) return;
      try {
        const idxSnap = await get(ref(db, `usernameIndex/${uname}`));
        if (!idxSnap.exists()) {
          showToast(`@${uname} not found.`);
          return;
        }
        const target = idxSnap.val();
        const updates = {};
        updates[`conversations/${groupId}/members/${target.ownerUid}`] = true;
        updates[`conversationMembers/${groupId}/${target.ownerUid}`] = true;
        updates[`users/${target.ownerUid}/conversations/${groupId}`] = true;
        await update(ref(db), updates);
        usernameInput.value = "";
        showToast(`Added @${uname} to group!`);
        openGroupInfoModal();
      } catch (err) {
        reportDatabaseError("addGroupMemberByUsername", err);
      }
    };

    // TYPING INDICATOR
    window.handleInputTyping = (el) => {
      autoResizeTextarea(el);
      if (!activeConversationId || !currentUser) return;
      const myPersona = myIdentities[defaultIdentityId] || Object.values(myIdentities)[0];
      const typingRef = ref(db, `conversations/${activeConversationId}/typing/${currentUser.uid}`);
      set(typingRef, myPersona ? myPersona.displayName : "Someone");
      if (typingTimeout) clearTimeout(typingTimeout);
      typingTimeout = setTimeout(() => {
        set(typingRef, null);
      }, 3000);
    };

    // MESSAGE SENDING & KEYBOARD PRESERVATION
    let sendHandledByPointer = false;

    window.preventBlur = (e) => { if (e && e.cancelable) e.preventDefault(); };

    window.handleSendPointerDown = (e) => {
      if (e && e.cancelable) e.preventDefault();
      sendHandledByPointer = true;
      window.handleSendMessage();
      const input = document.getElementById("messageInput");
      if (input) input.focus({ preventScroll: true });
      setTimeout(() => { sendHandledByPointer = false; }, 350);
    };

    window.handleSendButtonClick = (e) => {
      if (sendHandledByPointer) return;
      window.handleSendMessage();
      const input = document.getElementById("messageInput");
      if (input) input.focus({ preventScroll: true });
    };

    window.autoResizeTextarea = (el) => {
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 110) + "px";
    };

    window.toggleEmojiBar = () => {
      const bar = document.getElementById("emojiQuickBar");
      bar.classList.toggle("hidden");
      const input = document.getElementById("messageInput");
      if (input) input.focus({ preventScroll: true });
    };

    window.insertEmoji = (emoji) => {
      const input = document.getElementById("messageInput");
      if (!input) return;
      input.value += emoji;
      input.focus({ preventScroll: true });
    };

    window.setReplyQuote = (senderName, snippet) => {
      replyQuoteState = { senderName, snippet };
      document.getElementById("replyPreviewSender").textContent = `Replying to ${senderName}`;
      document.getElementById("replyPreviewText").textContent = snippet;
      document.getElementById("replyPreviewBar").classList.remove("hidden");
      const input = document.getElementById("messageInput");
      if (input) input.focus({ preventScroll: true });
    };

    window.clearReplyQuote = () => {
      replyQuoteState = null;
      document.getElementById("replyPreviewBar").classList.add("hidden");
    };


    const draftInput21=document.getElementById('messageInput');
    const draftTools21=document.createElement('div');draftTools21.className='flex items-center justify-between px-3 py-1 text-xs opacity-75';
    const draftCount21=document.createElement('span');draftCount21.textContent='0 characters';
    const clearDraft21=document.createElement('button');clearDraft21.type='button';clearDraft21.textContent='Clear draft';clearDraft21.onclick=()=>{draftInput21.value='';draftInput21.dispatchEvent(new Event('input',{bubbles:true}));};
    draftTools21.append(draftCount21,clearDraft21);draftInput21.parentElement.before(draftTools21);
    draftInput21.addEventListener('input',()=>{draftCount21.textContent=draftInput21.value.length+' characters';});
    window.handleSendMessage = async () => {
      if (!currentUser || !activeConversationId) return;
      const input = document.getElementById("messageInput");
      const text = input.value.trim();
      if (!text) return;

      const selectedId = document.getElementById("chatPersonaSelect").value || defaultIdentityId;
      const persona = myIdentities[selectedId] || Object.values(myIdentities)[0];
      if (!persona) {
        showToast("Create an identity in Studio first!");
        return;
      }

      const quoted = replyQuoteState ? { ...replyQuoteState } : null;
      playSynthPop(640, 0.05);

      const now = Date.now();
      const newMsgRef = push(ref(db, `messages/${activeConversationId}`));

      try {
        const convId=activeConversationId;
        if(activeConversationId!==convId)throw Error("Conversation changed");
        await set(newMsgRef, {
          conversationId: activeConversationId,
          senderUid: currentUser.uid,
          senderIdentityId: persona.identityId,
          senderUsername: persona.username,
          senderDisplayName: persona.displayName,
          senderPhotoURL: persona.photoURL,
          text, replyTo: quoted,
          createdAt: now,
          deleted: false
        });

        await update(ref(db, `conversations/${activeConversationId}`), {
          lastMessage: text,
          lastMessageAt: now,
          updatedAt: now
        });

        if(input.value.trim()===text){input.value="";draftCount21.textContent="0 characters";}
        window.clearReplyQuote();
        // Clear typing indicator
        set(ref(db, `conversations/${activeConversationId}/typing/${currentUser.uid}`), null);
      } catch (err) {
        reportDatabaseError(`messages/${activeConversationId}`, err);
      }
    };

    window.handleReaction = async (messageId, emoji) => {
      if (!activeConversationId || !currentUser) return;
      playSynthPop(780, 0.04);
      try {
        await update(ref(db, `messages/${activeConversationId}/${messageId}/reactions`), {
          [currentUser.uid]: emoji
        });
      } catch (err) {
        reportDatabaseError("messageReaction", err);
      }
    };

    window.handleDeleteMessage = async (messageId) => {
      if (!activeConversationId || !currentUser) return;
      try {
        await update(ref(db, `messages/${activeConversationId}/${messageId}`), {
          text: null, replyTo: null, envelope20: null,
          deleted: true
        });
      } catch (err) {
        reportDatabaseError(`deleteMessage/${messageId}`, err);
      }
    };

    // MESSAGE FORWARDING
    let messageToForward = null;
    window.openForwardModal = (textSnippet) => {
      messageToForward = textSnippet;
      const list = document.getElementById("forwardConversationsList");
      const convs = Object.values(conversationsCache);
      list.innerHTML = convs.map((c) => {
        const info = getChatDisplayInfo(c);
        return `
          <button onclick="confirmForwardMessage('${c.conversationId}')" class="w-full p-3 rounded-xl gtx-card flex items-center justify-between hover:bg-white/5 text-left">
            <span class="font-bold text-xs text-white">${escapeHtml(info.name)}</span>
            <span class="text-[10px] gtx-accent-text">Forward →</span>
          </button>
        `;
      }).join("");
      openModal("forwardModal");
    };

    window.confirmForwardMessage = async (targetConvId) => {
      if (!messageToForward || !currentUser) return;
      const persona = myIdentities[defaultIdentityId] || Object.values(myIdentities)[0];
      const now = Date.now();
      try {
        const target=push(ref(db, `messages/${targetConvId}`));
        await set(target, {
          conversationId: targetConvId,
          senderUid: currentUser.uid,
          senderIdentityId: persona?.identityId || "gtx",
          senderUsername: persona?.username || "user",
          senderDisplayName: persona?.displayName || "User",
          senderPhotoURL: persona?.photoURL || "",
          text: `[Forwarded] ${messageToForward}`,
          createdAt: now,
          deleted: false
        });
        await update(ref(db, `conversations/${targetConvId}`), {
          lastMessage: `[Forwarded] ${messageToForward}`,
          lastMessageAt: now
        });
        closeModal("forwardModal");
        showToast("Message forwarded successfully!");
      } catch (err) {
        reportDatabaseError("forwardMessage", err);
      }
    };

    function renderMessages(msgs) {
      const container = document.getElementById("messagesContainer");
      if (msgs.length === 0) {
        container.innerHTML = `
          <div class="text-center text-xs text-slate-400 my-10 p-4 rounded-2xl gtx-card max-w-xs mx-auto">
            <i class="fa-solid fa-bolt gtx-accent-text text-lg mb-1"></i>
            <div class="font-bold text-white">Start the Conversation!</div>
            <p class="mt-0.5">Messages appear instantly in real time.</p>
          </div>`;
        return;
      }

      container.innerHTML = msgs.map((m) => {
        const isMine = m.senderUid === currentUser.uid;
        const timeStr = new Date(m.createdAt || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const reactionsObj = m.reactions || {};
        const reactionList = Object.values(reactionsObj);
        const safeSenderName = escapeHtml(m.senderDisplayName || "User").replace(/'/g, "\\'");
        const safeSnippet = escapeHtml((m.text || "").slice(0, 50)).replace(/'/g, "\\'");

        return `
          <div class="chat-message-row group flex items-end gap-2.5 ${isMine ? "justify-end" : "justify-start"}">
            ${!isMine ? `<img src="${escapeHtml(getAvatar(m.senderPhotoURL, m.senderUsername))}" class="w-8 h-8 rounded-full object-cover border-2 gtx-accent-border bg-slate-800 shrink-0" />` : ""}
            <div class="chat-message-bubble max-w-[82%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 shadow-md ${isMine ? "gtx-accent-bg rounded-br-none" : "gtx-card rounded-bl-none"}">
              <div class="chat-message-meta flex items-center justify-between gap-2 mb-1">
                <div class="flex items-center gap-1.5">
                  <span class="font-extrabold text-xs tracking-wide ${isMine ? "underline decoration-black/25" : "gtx-accent-text"}">
                    ${escapeHtml(m.senderDisplayName || "User")}
                  </span>
                  <span class="text-[10px] opacity-80 font-semibold">@${escapeHtml(m.senderUsername || "id")}</span>
                </div>
                <span class="text-[10px] opacity-75">${timeStr}</span>
              </div>

              ${m.replyTo ? `
                <div class="mb-1.5 px-2.5 py-1 rounded-lg bg-black/20 border-l-2 border-current text-[11px] opacity-90">
                  <div class="font-bold">${escapeHtml(m.replyTo.senderName)}</div>
                  <div class="truncate">${escapeHtml(m.replyTo.snippet)}</div>
                </div>
              ` : ""}

              ${m.type === "voice" && m.audioUrl ? `<div class="my-2"><audio controls preload="metadata" class="max-w-full" src="${escapeHtml(m.audioUrl)}"></audio><div class="text-[10px] opacity-70 mt-1"><i class="fa-solid fa-microphone mr-1"></i>Voice message</div></div>` : `<div class="message-body text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed ${m.deleted ? "italic opacity-60" : ""}">${escapeHtml(m.text || "")}</div>`}

              <div class="chat-message-actions mt-1.5 pt-1 border-t border-black/10 flex items-center justify-between gap-2 text-[10px]">
                <div class="flex items-center gap-1">
                  <button type="button" onclick="handleReaction('${m.messageId}', '🔥')" class="hover:scale-125 transition">🔥</button>
                  <button type="button" onclick="handleReaction('${m.messageId}', '❤️')" class="hover:scale-125 transition">❤️</button>
                  <button type="button" onclick="handleReaction('${m.messageId}', '😂')" class="hover:scale-125 transition">😂</button>
                  <button type="button" onclick="handleReaction('${m.messageId}', '⚡')" class="hover:scale-125 transition">⚡</button>
                  ${reactionList.length > 0 ? `<span class="ml-1 px-1.5 py-0.5 rounded-full bg-black/25 font-bold">${reactionList.join("")}</span>` : ""}
                </div>
                <div class="flex items-center gap-2 opacity-80">
                  <button type="button" onclick="openForwardModal('${safeSnippet}')" class="hover:underline">Forward</button>
                  ${!m.deleted ? `<button type="button" onclick="setReplyQuote('${safeSenderName}', '${safeSnippet}')" class="hover:underline font-semibold">Reply</button>` : ""}
                  ${isMine && !m.deleted ? `<button type="button" onclick="editOwnMessage('${m.messageId}')" class="hover:underline">Edit</button><button type="button" onclick="handleDeleteMessage('${m.messageId}')" class="hover:underline">Delete</button>` : ""}
                </div>
              </div>
            </div>
            ${isMine ? `<img src="${escapeHtml(getAvatar(m.senderPhotoURL, m.senderUsername))}" class="w-7 h-7 rounded-full object-cover border gtx-accent-border bg-slate-800 shrink-0 hidden sm:block" />` : ""}
          </div>
        `;
      }).join("");

      container.scrollTop = container.scrollHeight;
    }

    document.getElementById("messageInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        window.handleSendMessage();
      }
    });

    // AUTH FORMS
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("loginEmail").value.trim();
      const pass = document.getElementById("loginPassword").value;
      try {
        await signInWithEmailAndPassword(auth, email, pass);
      } catch (err) {
        showAuthAlert(err.message, true);
      }
    });

    document.getElementById("registerForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("regEmail").value.trim();
      const pass = document.getElementById("regPassword").value;
      const username = cleanUsername(document.getElementById("regUsername").value);
      const displayName = document.getElementById("regDisplayName").value.trim();
      const customPhoto = document.getElementById("regPhotoURL").value.trim();

      if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/.test(pass)) {
        showAuthAlert("Password must be at least 8 characters and include uppercase, lowercase and a special character.", true); return;
      }
      if (username.length < 3) {
        showAuthAlert("Username must be at least 3 lowercase characters.", true);
        return;
      }

      isRegistering = true;
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, pass);
        const uid = cred.user.uid;

        const existingSnap = await get(ref(db, `usernameIndex/${username}`));
        const finalUsername = existingSnap.exists() ? `${username}_${Math.floor(100 + Math.random() * 900)}` : username;

        const identityId = push(ref(db, "identities")).key;
        const avatar = getAvatar(customPhoto, finalUsername);
        const now = Date.now();

        const updates = {};
        updates[`users/${uid}/email`] = email;
        updates[`users/${uid}/createdAt`] = now;
        updates[`users/${uid}/defaultIdentityId`] = identityId;
        updates[`users/${uid}/identities/${identityId}`] = true;

        updates[`identities/${identityId}`] = {
          identityId,
          ownerUid: uid,
          username: finalUsername,
          displayName,
          photoURL: avatar,
          bio: "Primary GTX Identity",
          isPublic: true,
          createdAt: now
        };
        updates[`usernameIndex/${finalUsername}`] = {
          identityId,
          ownerUid: uid,
          displayName,
          photoURL: avatar
        };

        await update(ref(db), updates);
        isRegistering = false;
        await initializeAuthenticatedUser(cred.user);
      } catch (err) {
        isRegistering = false;
        showAuthAlert(err.message, true);
        reportDatabaseError("registration init", err);
      }
    });

    // UI HELPERS
    function renderIdentitySelectors() {
      const list = Object.values(myIdentities);
      const sel = document.getElementById("sidebarIdentitySelect");
      const badge = document.getElementById("activeGlobalPersonaBadge");

      if (list.length === 0) {
        sel.innerHTML = `<option value="">No persona yet</option>`;
        badge.textContent = "Create a persona in Studio";
        return;
      }

      sel.innerHTML = list.map((id) =>
        `<option value="${id.identityId}" ${id.identityId === defaultIdentityId ? "selected" : ""}>${escapeHtml(id.displayName)} (@${escapeHtml(id.username)})</option>`
      ).join("");

      const active = myIdentities[defaultIdentityId] || list[0];
      badge.innerHTML = `Active: <strong class="text-white">${escapeHtml(active.displayName)}</strong> (@${escapeHtml(active.username)})`;
    }

    function renderIdentitiesModalList() {
      const container = document.getElementById("myIdentitiesList");
      const list = Object.values(myIdentities);
      container.innerHTML = list.map((id) => `
        <div class="p-3 rounded-xl gtx-card flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <img src="${escapeHtml(getAvatar(id.photoURL, id.username))}" class="w-10 h-10 rounded-full object-cover border-2 gtx-accent-border bg-slate-800 shrink-0" />
            <div class="min-w-0">
              <div class="font-extrabold text-xs truncate">${escapeHtml(id.displayName)}</div>
              <div class="text-[11px] gtx-accent-text font-semibold truncate">@${escapeHtml(id.username)}</div>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button onclick="populateEditIdentity('${id.identityId}')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold">Edit</button>
            <button onclick="deleteIdentity('${id.identityId}')" class="px-2.5 py-1 rounded-lg bg-red-950/70 hover:bg-red-900 text-xs text-red-300 font-semibold">Delete</button>
          </div>
        </div>
      `).join("");
    }

    window.populateEditIdentity = (identityId) => {
      const id = myIdentities[identityId];
      if (!id) return;
      document.getElementById("identityFormTitle").textContent = `Edit @${id.username}`;
      document.getElementById("cancelEditIdentityBtn").classList.remove("hidden");
      document.getElementById("editIdentityId").value = id.identityId;
      document.getElementById("identityUsername").value = id.username;
      document.getElementById("identityDisplayName").value = id.displayName;
      document.getElementById("identityPhotoURL").value = id.photoURL || "";
      document.getElementById("studioAvatarPreview").src = getAvatar(id.photoURL, id.username);
      document.getElementById("identityBio").value = id.bio || "";
      document.getElementById("identityIsPublic").checked = id.isPublic !== false;
    };

    window.resetIdentityForm = () => {
      document.getElementById("identityFormTitle").textContent = "Create New Persona";
      document.getElementById("cancelEditIdentityBtn").classList.add("hidden");
      document.getElementById("editIdentityId").value = "";
      document.getElementById("identityForm").reset();
      document.getElementById("studioAvatarPreview").src = "https://api.dicebear.com/7.x/bottts-neutral/svg?seed=shadow";
    };

    window.handleSwitchDefaultIdentity = async (identityId) => {
      defaultIdentityId = identityId;
      if (currentUser) {
        await update(ref(db, `users/${currentUser.uid}`), { defaultIdentityId });
      }
      renderIdentitySelectors();
      showToast("Default persona updated");
    };

    window.handleLogout = () => {
      sessionStorage.removeItem("gtx_active_conv");
      signOut(auth);
    };

    window.handleForgotPassword = async () => {
      const email = document.getElementById("loginEmail").value.trim();
      if (!email) return showAuthAlert("Enter your email address above first.", true);
      try {
        await sendPasswordResetEmail(auth, email);
        showAuthAlert("Password reset email sent!", false);
      } catch (e) {
        showAuthAlert(e.message, true);
      }
    };

    window.switchAuthTab = (tab) => {
      const isLogin = tab === "login";
      document.getElementById("loginForm").classList.toggle("hidden", !isLogin);
      document.getElementById("registerForm").classList.toggle("hidden", isLogin);
      document.getElementById("tabLoginBtn").className = isLogin
        ? "py-2 text-xs font-bold rounded-lg gtx-accent-bg transition"
        : "py-2 text-xs font-bold rounded-lg text-slate-400 hover:text-white transition";
      document.getElementById("tabRegisterBtn").className = !isLogin
        ? "py-2 text-xs font-bold rounded-lg gtx-accent-bg transition"
        : "py-2 text-xs font-bold rounded-lg text-slate-400 hover:text-white transition";
    };

    function showAuthAlert(msg, isError) {
      const el = document.getElementById("authAlert");
      el.textContent = msg;
      el.className = `mb-4 p-3 rounded-xl text-xs border ${
        isError ? "bg-red-950/60 border-red-500/40 text-red-200" : "bg-emerald-950/60 border-emerald-500/40 text-emerald-200"
      }`;
      el.classList.remove("hidden");
    }

    window.togglePass = (id) => {
      const el = document.getElementById(id);
      el.type = el.type === "password" ? "text" : "password";
    };

    window.openModal = (id) => document.getElementById(id).classList.remove("hidden");
    window.closeModal = (id) => document.getElementById(id).classList.add("hidden");
    window.closeMobileChat = () => {
      document.getElementById("sidebarPanel").classList.remove("hidden");
      document.getElementById("chatPanel").classList.add("hidden");
    };

    window.copyRulesToClipboard = () => {
      const textarea = document.createElement("textarea");
      textarea.value = RTDB_RULES_JSON;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      showToast("database.rules.json copied to clipboard!");
    };

    function escapeHtml(str) {
      return String(str || "").replace(/[&<>"']/g, (m) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[m]));
    }

    // ==========================================
    // GTX 1.6 SETTINGS, DIRECTORY TABS & DESKTOP NAV
    // ==========================================
    let groupCandidateUsers = [];
    let currentSidebarSection = "chats";
    let currentDirectoryLetter = "ALL";
    let currentEmojiCategory = "smileys";
    let mutedChatMap = {};
    let soundVolume = Math.max(0, Math.min(100, Number(localStorage.getItem("gtx_sound_volume") || 40))) / 100;
    try {
      mutedChatMap = JSON.parse(localStorage.getItem("gtx_muted_chats") || "{}") || {};
    } catch (_) { mutedChatMap = {}; }

    const emojiCategories = {
      recent: "🕒 🔥 ❤️ 😂 ⚡ 🙌 😎 🚀 💯 ✨ 👑 🫶 🥹 🫡 🤝 🥳 🧠 🦋 🌈 🪐 🌠 🌃 🌄 🌅 🌆 🌇 🌉 🏙️ 🏰 🗼 🗽 🛸 🚁 🚂 🚆 🚢 ⛵ 🛶 🏍️ 🛻",
      smileys: "😀 😃 😄 😁 😆 😅 😂 🙂 🙃 🥹 😉 😊 😍 🥰 😘 😎 🤓 🥳 😭 😤 🤔 🫠 🫡 🤯 🥺 😴 🤗 🙄 😇 🤩 🥲 😌 😏 🤭 🫣 🫢 🫨 😵‍💫 🥴 🤤 🥱 🫠 😮‍💨 😬 🥸 🤠 😈 👻 💀 🤖 👽",
      people: "👋 🙌 🫶 🤝 👏 💪 🙏 🧑‍💻 👨‍🚀 👩‍🎨 🧑‍🔬 🕺 💃 🧍 🧘 🫂 🧑‍🚀 🧑‍🎤 🧑‍🍳 🧑‍🏫 🧑‍🚒 🧑‍⚕️ 🧑‍🔧 🧑‍🚀 🧔‍♂️ 🧕 🧙 🧛 🧟 🦸 🦹",
      animals: "🐶 🐱 🐼 🦊 🐻 🐸 🦁 🐯 🐵 🐧 🦋 🐢 🦖 🐬 🦉 🐺 🦄 🐙 🦈 🦭 🦩 🦚 🦜 🐝 🐞 🐌 🦔 🦥 🦦 🦫 🦬 🦣 🐉 🐲",
      food: "🍕 🍔 🍟 🌮 🍜 🍣 🍩 🍫 🍓 🍉 🥑 ☕ 🧋 🍿 🍰 🥐 🥨 🧀 🥞 🧇 🥓 🥗 🍱 🥟 🍤 🧁 🍪 🍭 🍬 🍯 🥭 🍍 🫐 🍒",
      travel: "🚀 🌌 🌍 🌙 ⭐ ✨ 🌈 🏔️ 🏖️ 🚗 ✈️ 🚲 🪐 🌠 🌃 🌄 🌅 🌆 🌇 🌉 🏙️ 🏰 🗼 🗽 🛸 🚁 🚂 🚆 🚢 ⛵ 🛶 🏍️ 🛻",
      activities: "⚽ 🏀 🎮 🎧 🎸 🎯 🏆 🏋️ 🎨 🎬 🧩 🎲 🃏 🎳 🏸 🏓 🥊 🥋 🏹 🛹 🛼 🪁 🎤 🎹 🥁 🎻 🪇 🏕️ 🧗",
      objects: "💻 📱 🎁 💎 🔑 📷 🔭 🧠 💡 🛠️ 🕶️ ⌚ 🧭 🧳 🧸 🪄 🪞 🪩 🧪 🧬 🛰️ 🧯 🪫 🔋 🧲 🪛 🪜 🧵 🪡 🧶",
      symbols: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💯 🔥 ⚡ ♻️ ☮️ ♾️ 💜 🤎 🩷 🩵 🩶 ❤️‍🔥 ❤️‍🩹 💔 💖 💗 💓 💞 💘 💝 💟 ❣️ 🚩 🏳️‍🌈 🏳️‍⚧️ ☯️ ⚛️",
      flags: "🇮🇳 🇺🇸 🇬🇧 🇨🇦 🇦🇺 🇫🇷 🇩🇪 🇯🇵 🇰🇷 🇧🇷 🇵🇰 🇳🇿 🇸🇬 🇦🇪 🇸🇦 🇮🇹 🇪🇸 🇲🇽 🇿🇦 🇳🇵 🇧🇩 🇱🇰 🇺🇦 🇸🇪 🇳🇴 🇨🇭 🇹🇷 🇮🇩 🇹🇭 🇻🇳"
    };

    window.openCreateGroupModal = async () => {
      selectedGroupMemberUids.clear();
      const search = document.getElementById("groupMemberSearchInput");
      if (search) search.value = "";
      await loadGroupCandidateUsers();
      updateGroupSelectedCount();
      openModal("createGroupModal");
    };

    // The 1.1 group picker is intentionally limited to accepted contacts.
    async function loadGroupCandidateUsers() {
      await loadDirectoryUsersCache();
      groupCandidateUsers = getMyAcceptedFriendsDetailed();
      renderGroupMemberCandidates(groupCandidateUsers);
    }

    function renderGroupMemberCandidates(candidates) {
      const container = document.getElementById("groupMemberCandidatesList");
      if (!container) return;
      if (!candidates.length) {
        container.innerHTML = `<div class="text-xs opacity-70 text-center py-5">No accepted friends yet. Add friends before creating a group.</div>`;
        updateGroupSelectedCount();
        return;
      }
      container.innerHTML = candidates.map((u) => {
        const checked = selectedGroupMemberUids.has(u.ownerUid);
        return `
          <label class="flex items-center justify-between gap-2 p-2.5 rounded-xl hover:bg-white/5 cursor-pointer border ${checked ? "border-sky-400/50 bg-sky-500/10" : "border-transparent"}">
            <span class="flex items-center gap-2.5 min-w-0">
              <img src="${escapeHtml(getAvatar(u.photoURL, u.username))}" class="w-9 h-9 rounded-full object-cover border gtx-accent-border shrink-0" />
              <span class="min-w-0">
                <span class="block text-xs font-bold truncate">${escapeHtml(u.displayName)}</span>
                <span class="block text-[10px] gtx-accent-text truncate">@${escapeHtml(u.username)}</span>
              </span>
            </span>
            <input type="checkbox" name="groupMemberCheckbox" value="${escapeHtml(u.ownerUid)}" ${checked ? "checked" : ""} onchange="toggleGroupMember('${u.ownerUid}', this.checked)" class="w-4 h-4 accent-sky-400 shrink-0" />
          </label>`;
      }).join("");
      updateGroupSelectedCount();
    }

    window.toggleGroupMember = (uid, checked) => {
      if (checked) selectedGroupMemberUids.add(uid);
      else selectedGroupMemberUids.delete(uid);
      updateGroupSelectedCount();
    };

    window.toggleSelectAllGroupFriends = (selectAll) => {
      if (selectAll) groupCandidateUsers.forEach((u) => selectedGroupMemberUids.add(u.ownerUid));
      else selectedGroupMemberUids.clear();
      renderGroupMemberCandidates(groupCandidateUsers);
    };

    window.filterGroupMemberCandidates = (value) => {
      const q = String(value || "").trim().toLowerCase();
      const filtered = !q ? groupCandidateUsers : groupCandidateUsers.filter((u) =>
        String(u.username || "").toLowerCase().includes(q) ||
        String(u.displayName || "").toLowerCase().includes(q)
      );
      renderGroupMemberCandidates(filtered);
    };

    function updateGroupSelectedCount() {
      const count = document.getElementById("selectedGroupMembersCount");
      const chips = document.getElementById("selectedGroupMemberChips");
      if (count) count.textContent = String(selectedGroupMemberUids.size);
      if (!chips) return;
      const selected = groupCandidateUsers.filter((u) => selectedGroupMemberUids.has(u.ownerUid));
      chips.classList.toggle("hidden", selected.length === 0);
      chips.innerHTML = selected.map((u) => `
        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-[10px]">
          ${escapeHtml(u.displayName)}
          <button type="button" onclick="toggleGroupMember('${u.ownerUid}', false); filterGroupMemberCandidates(document.getElementById('groupMemberSearchInput').value)" aria-label="Remove ${escapeHtml(u.displayName)}">×</button>
        </span>`).join("");
    }

    // Contacts directory: all public indexed identities, A-Z quick index,
    // and live username prefix search.
    window.showSidebarSection = async (section) => {
      currentSidebarSection = section;
      const chats = document.getElementById("conversationList");
      const directory = document.getElementById("sidebarDirectoryPanel");
      const heading = document.getElementById("sidebarSectionTitle");
      const search = document.getElementById("sidebarDirectorySearch");
      if (chats) chats.classList.toggle("hidden", section !== "chats");
      if (directory) directory.classList.toggle("hidden", section === "chats");
      if (heading) heading.textContent = section === "chats" ? "Chats" : section === "contacts" ? "Contacts" : "Groups";
      if (search) search.classList.toggle("hidden", section !== "contacts");
      document.querySelectorAll("[data-sidebar-section]").forEach((btn) => {
        const active = btn.getAttribute("data-sidebar-section") === section;
        btn.classList.toggle("gtx-accent-bg", active);
        btn.classList.toggle("gtx-card", !active);
        btn.classList.toggle("opacity-70", !active);
      });
      if (section !== "chats") {
        if (section === "contacts") {
          await loadDirectoryUsersCache();
          renderContactsDirectory();
        } else {
          renderGroupsDirectory();
        }
      }
    };

    function renderGroupsDirectory() {
      const panel = document.getElementById("sidebarDirectoryPanel");
      if (!panel) return;
      const groups = Object.values(conversationsCache).filter((c) => c && c.isGroup)
        .sort((a, b) => (b.lastMessageAt || 0) - (a.lastMessageAt || 0));
      panel.innerHTML = groups.length ? groups.map((g) => `
        <button onclick="openConversation('${g.conversationId}')" class="w-full p-3 flex items-center gap-3 text-left hover:bg-white/5 border-b border-white/5">
          <img src="${escapeHtml(getAvatar(g.groupPhoto, g.groupName))}" class="w-10 h-10 rounded-full object-cover border gtx-accent-border" />
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-bold truncate">${escapeHtml(g.groupName || "Group")}</span>
            <span class="block text-[11px] opacity-65">${Object.keys(g.members || {}).length} members</span>
          </span>
          <i class="fa-solid fa-chevron-right text-xs opacity-50"></i>
        </button>`).join("") : `<div class="p-6 text-center text-xs opacity-65">No groups yet. Use the Group button to create one.</div>`;
    }

    function renderContactsDirectory() {
      const panel = document.getElementById("sidebarDirectoryPanel");
      if (!panel) return;
      const q = String(document.getElementById("contactsSearchInput")?.value || "").trim().toLowerCase();
      const users = directoryUsersCache.filter((u) => {
        if (!u?.ownerUid || u.ownerUid === currentUser?.uid) return false;
        const name = String(u.displayName || "").toLowerCase();
        const username = String(u.username || "").toLowerCase();
        const letterOk = currentDirectoryLetter === "ALL" ||
          (name.charAt(0).toUpperCase() === currentDirectoryLetter) ||
          (username.charAt(0).toUpperCase() === currentDirectoryLetter);
        const queryOk = !q || name.includes(q) || username.includes(q);
        return letterOk && queryOk;
      }).sort((a, b) => String(a.displayName || a.username).localeCompare(String(b.displayName || b.username)));

      panel.innerHTML = `
        <div class="sticky top-0 z-10 p-2 gtx-panel border-b border-white/10">
          <div class="text-[10px] opacity-70 mb-1.5">${users.length} public identities loaded</div>
          <div class="grid grid-cols-7 gap-1">
            ${["ALL", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => `
              <button onclick="setDirectoryLetter('${letter}')" class="py-1 rounded-lg text-[9px] font-bold ${currentDirectoryLetter === letter ? "gtx-accent-bg" : "gtx-card"}">${letter}</button>
            `).join("")}
          </div>
        </div>
        ${users.length ? users.map(renderUserDirectoryCard).join("") : `<div class="p-6 text-center text-xs opacity-65">No matching public identities. Search by username or display name.</div>`}`;
    }

    window.setDirectoryLetter = (letter) => {
      currentDirectoryLetter = letter;
      renderContactsDirectory();
    };

    window.handleContactsSearch = async (value) => {
      const q = String(value || "").trim().replace(/^@/, "").toLowerCase();
      if (q && cleanUsername(q)) {
        try {
          const snap = await get(query(ref(db, "usernameIndex"), orderByKey(), startAt(cleanUsername(q)), endAt(cleanUsername(q) + "\uf8ff"), limitToFirst(100)));
          const byKey = new Map(directoryUsersCache.map((u) => [`${u.ownerUid}:${u.identityId || u.username}`, u]));
          snap.forEach((child) => {
            const v = child.val() || {};
            if (v.ownerUid) {
              const u = { username: child.key, ...v };
              byKey.set(`${u.ownerUid}:${u.identityId || u.username}`, u);
            }
          });
          directoryUsersCache = Array.from(byKey.values());
        } catch (err) { reportDatabaseError("contacts prefix search", err); }
      }
      currentDirectoryLetter = "ALL";
      renderContactsDirectory();
    };

    // Settings panel keeps all common controls in one dedicated place.
    window.openSettingsModal = () => {
      const identity = myIdentities[defaultIdentityId] || Object.values(myIdentities)[0];
      const avatar = document.getElementById("settingsIdentityAvatar");
      const name = document.getElementById("settingsIdentityName");
      const username = document.getElementById("settingsIdentityUsername");
      if (identity) {
        if (avatar) avatar.src = getAvatar(identity.photoURL, identity.username);
        if (name) name.textContent = identity.displayName || "Your identity";
        if (username) username.textContent = `@${identity.username || "username"}`;
      }
      const sound = document.getElementById("settingsSoundToggle");
      const mute = document.getElementById("settingsMuteChatToggle");
      if (sound) sound.checked = soundEnabled;
      if (mute) mute.checked = !!(activeConversationId && mutedChatMap[activeConversationId]);
      const volume = document.getElementById("settingsSoundVolume");
      const volumeLabel = document.getElementById("settingsSoundVolumeLabel");
      if (volume) volume.value = String(Math.round(soundVolume * 100));
      if (volumeLabel) volumeLabel.textContent = `${Math.round(soundVolume * 100)}%`;
      openModal("settingsModal");
    };

    window.setSoundVolume = (value) => {
      soundVolume = Math.max(0, Math.min(100, Number(value) || 0)) / 100;
      localStorage.setItem("gtx_sound_volume", String(Math.round(soundVolume * 100)));
      const label = document.getElementById("settingsSoundVolumeLabel");
      if (label) label.textContent = `${Math.round(soundVolume * 100)}%`;
    };

    window.toggleChatMute = (enabled) => {
      if (!activeConversationId) {
        showToast("Open a conversation first to mute it.");
        const input = document.getElementById("settingsMuteChatToggle");
        if (input) input.checked = false;
        return;
      }
      mutedChatMap[activeConversationId] = !!enabled;
      localStorage.setItem("gtx_muted_chats", JSON.stringify(mutedChatMap));
      showToast(enabled ? "This chat is muted." : "Chat sounds enabled.");
    };

    // Rebind the existing sound toggle to the Settings checkbox and persist it.
    const originalToggleSoundEffects = window.toggleSoundEffects;
    window.toggleSoundEffects = () => {
      if (typeof originalToggleSoundEffects === "function") originalToggleSoundEffects();
      const input = document.getElementById("settingsSoundToggle");
      if (input) input.checked = soundEnabled;
    };

    window.openReportConversationModal = () => {
      if (!currentUser || !activeConversationId) {
        showToast("Open a conversation before reporting it.");
        return;
      }
      openModal("reportModal");
    };

    // Admin authorization is based on a Firebase custom claim or the existing
    // /admins/{uid} flag. No client-side admin bypass is created.
    async function checkAdminAuthorization(user) {
      isCurrentUserAdmin = false;
      try {
        const token = await user.getIdTokenResult(true);
        isCurrentUserAdmin = GTX_ADMIN_UIDS.includes(user.uid) || token?.claims?.admin === true;
        if (!isCurrentUserAdmin) {
          const adminSnap = await get(ref(db, `admins/${user.uid}`));
          isCurrentUserAdmin = adminSnap.val() === true;
        }
      } catch (err) {
        console.warn("Admin role check unavailable:", err);
      }
      const btn = document.getElementById("adminPanelNavBtn");
      if (btn) btn.classList.toggle("hidden", !isCurrentUserAdmin);
      if (user && !window.__gtxWarningsSubscribed) {
        window.__gtxWarningsSubscribed = true;
        onValue(ref(db, `userWarnings/${user.uid}`), (snap) => {
          const unread = Object.values(snap.val() || {}).filter(w => w && w.status === "unread");
          if (unread.length) {
            const latest = unread.sort((a,b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
            window.alert(`GTX ADMINISTRATOR WARNING\n\n${latest.reason}\n\nPlease review the community rules.`);
            const updates = {};
            unread.forEach(w => { if (w.warningId) updates[`userWarnings/${user.uid}/${w.warningId}/status`] = "read"; });
            if (Object.keys(updates).length) update(ref(db), updates).catch(err => console.warn("Could not mark warning as read", err));
          }
        }, (err) => console.warn("Warning listener unavailable:", err));
      }
    }

    window.openAdminPanelModal = () => {
      if (!isCurrentUserAdmin) {
        showToast("Administrator access is not enabled for this account.");
        return;
      }
      openModal("adminPanelModal");
      window.switchAdminTab("users");
    };

    window.switchAdminTab = (tab) => {
      document.querySelectorAll('[id^="adminTab_"]').forEach((el) => {
        el.className = el.id === `adminTab_${tab}`
          ? "px-3.5 py- rounded-xl gtx-accent-bg text-xs font-bold"
          : "px-3.5 py-1.6 rounded-xl gtx-card text-xs font-bold";
      });
      renderAdminActiveTab(tab);
    };

    window.renderAdminActiveTab = async (requestedTab) => {
      if (!isCurrentUserAdmin) return;
      const content = document.getElementById("adminPanelContent");
      if (!content) return;
      const activeTab = requestedTab || document.querySelector('[id^="adminTab_"].gtx-accent-bg')?.id?.replace("adminTab_", "") || "users";
      content.innerHTML = `<div class="text-xs opacity-70 p-4"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Loading administrator data...</div>`;
      try {
        if (activeTab === "users") {
          const snap = await get(ref(db, "users"));
          const users = snap.val() || {};
          const filter = String(document.getElementById("adminUserSearchInput")?.value || "").toLowerCase();
          const rows = Object.entries(users).filter(([uid, u]) => !filter || uid.toLowerCase().includes(filter) || String(u.email || "").toLowerCase().includes(filter));
          const stat = document.getElementById("adminStatUsers");
          if (stat) stat.textContent = String(Object.keys(users).length);
          content.innerHTML = rows.slice(0, 200).map(([uid, u]) => `
            <div class="p-3 rounded-xl gtx-card flex items-center justify-between gap-2">
              <div class="min-w-0"><div class="text-xs font-bold truncate">${escapeHtml(u.email || "No email")}</div><div class="text-[10px] opacity-60 truncate">${escapeHtml(uid)}</div><div class="text-[10px] ${u.suspended ? "text-rose-400" : "text-emerald-400"}">${u.suspended ? "Suspended" : "Active"}</div></div>
              <button onclick="issueUserWarning('${uid}')" class="shrink-0 px-3 py-2 rounded-xl gtx-card text-xs font-bold text-amber-400"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Warn</button>
            </div>`).join("") || `<div class="text-xs opacity-65 p-4">No users match this filter.</div>`;
        } else if (activeTab === "warnings") {
          const snap = await get(ref(db, "userWarnings"));
          const all = snap.val() || {};
          const warnings = Object.entries(all).flatMap(([targetUid, entries]) => Object.entries(entries || {}).map(([id, w]) => ({ targetUid, id, ...w }))).sort((a,b) => (b.createdAt || 0) - (a.createdAt || 0));
          content.innerHTML = warnings.slice(0, 150).map(w => `
            <div class="p-3 rounded-xl gtx-card"><div class="flex justify-between gap-2"><b class="text-xs text-amber-400">Warning issued</b><span class="text-[10px] opacity-60">${new Date(w.createdAt || Date.now()).toLocaleString()}</span></div><div class="text-[11px] mt-1">User: ${escapeHtml(w.targetUid)}</div><div class="text-xs mt-1">${escapeHtml(w.reason || "No reason supplied")}</div><div class="text-[10px] opacity-60 mt-1">By: ${escapeHtml(w.adminUid || "Unknown")}</div></div>`).join("") || `<div class="text-xs opacity-65 p-4">No warnings have been issued.</div>`;
        } else if (activeTab === "reports") {
          const snap = await get(ref(db, "reports"));
          const reports = Object.values(snap.val() || {});
          const stat = document.getElementById("adminStatReports");
          if (stat) stat.textContent = String(reports.length);
          content.innerHTML = reports.slice(-100).reverse().map((r) => `
            <div class="p-3 rounded-xl gtx-card"><div class="text-xs font-bold">${escapeHtml(r.reason || "Report")}</div><div class="text-[11px] opacity-75 mt-1">${escapeHtml(r.details || "No details supplied")}</div><div class="text-[10px] opacity-50 mt-1">Reporter: ${escapeHtml(r.reporterUid || "Unknown")} • ${new Date(r.createdAt || Date.now()).toLocaleString()}</div></div>`).join("") || `<div class="text-xs opacity-65 p-4">No reports have been submitted.</div>`;
        } else if (activeTab === "audit") {
          const snap = await get(ref(db, "adminAuditLogs"));
          const logs = Object.values(snap.val() || {});
          content.innerHTML = logs.slice(-100).reverse().map((r) => `
            <div class="p-3 rounded-xl gtx-card"><div class="text-xs font-bold">${escapeHtml(r.action || "Admin action")}</div><div class="text-[11px] opacity-75">${escapeHtml(r.reason || "")}</div><div class="text-[10px] opacity-50">${escapeHtml(r.adminUid || "")} • ${new Date(r.createdAt || Date.now()).toLocaleString()}</div></div>`).join("") || `<div class="text-xs opacity-65 p-4">No audit logs available.</div>`;
        } else {
          content.innerHTML = `<div class="p-4 rounded-xl gtx-card text-xs opacity-70">This administrator section is not available.</div>`;
        }
      } catch (err) {
        reportDatabaseError(`admin ${activeTab}`, err);
        content.innerHTML = `<div class="p-4 text-xs text-rose-300">Unable to load this section. Confirm administrator access in Firebase.</div>`;
      }
    };

    window.issueUserWarning = async (targetUid) => {
      if (!isCurrentUserAdmin || !currentUser) { showToast("Administrator access required."); return; }
      if (!targetUid || GTX_ADMIN_UIDS.includes(targetUid)) { showToast("You cannot warn a protected administrator account."); return; }
      const reason = window.prompt("Enter the warning reason (shown to the user):");
      if (reason === null) return;
      const cleanReason = String(reason).trim().slice(0, 1000);
      if (cleanReason.length < 5) { showToast("Please enter a clear warning reason (at least 5 characters)."); return; }
      try {
        const warningId = push(ref(db, `userWarnings/${targetUid}`)).key;
        const warning = { warningId, targetUid, adminUid: currentUser.uid, reason: cleanReason, createdAt: Date.now(), status: "unread", version: "1.8" };
        const updates = {};
        updates[`userWarnings/${targetUid}/${warningId}`] = warning;
        const logId = push(ref(db, "adminAuditLogs")).key;
        updates[`adminAuditLogs/${logId}`] = { action: "USER_WARNING_ISSUED", targetUid, adminUid: currentUser.uid, reason: cleanReason, createdAt: Date.now() };
        await update(ref(db), updates);
        showToast("Warning sent to user.");
        window.switchAdminTab("warnings");
      } catch (err) {
        console.error("Warning delivery failed:", err);
        showToast("Warning could not be sent. Check Firebase rules and admin registration.");
      }
    };

    document.getElementById("reportForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!currentUser || !activeConversationId) return;
      const reason = document.getElementById("reportReasonInput").value;
      const details = document.getElementById("reportDetailsInput").value.trim();
      try {
        const reportId = push(ref(db, "reports")).key;
        const conv = conversationsCache[activeConversationId] || {};
        await set(ref(db, `reports/${reportId}`), {
          reportId,
          reporterUid: currentUser.uid,
          conversationId: activeConversationId,
          reason,
          details: details.slice(0, 1500),
          createdAt: Date.now(),
          status: "open"
        });
        closeModal("reportModal");
        e.target.reset();
        showToast("Report submitted.");
      } catch (err) { reportDatabaseError("submit report", err); }
    });

    // Emoji drawer functions.
    function initEmojiPicker() {
      window.switchEmojiCategory("smileys");
    }

    window.toggleEmojiDrawer = () => {
      const drawer = document.getElementById("emojiPickerDrawer");
      if (!drawer) return;
      drawer.classList.toggle("hidden");
      if (!drawer.classList.contains("hidden")) renderEmojiGrid(currentEmojiCategory);
    };

    window.switchEmojiCategory = (category) => {
      currentEmojiCategory = category;
      document.querySelectorAll(".emoji-cat-btn").forEach((btn) => {
        btn.classList.remove("gtx-accent-bg");
        btn.classList.add("gtx-card");
      });
      const active = Array.from(document.querySelectorAll(".emoji-cat-btn")).find((btn) => btn.getAttribute("onclick")?.includes(`'${category}'`));
      if (active) { active.classList.add("gtx-accent-bg"); active.classList.remove("gtx-card"); }
      renderEmojiGrid(category);
    };

    function renderEmojiGrid(category, search = "") {
      const grid = document.getElementById("emojiGridContainer");
      if (!grid) return;
      const all = Object.entries(emojiCategories).flatMap(([cat, value]) => value.split(/\s+/).map((emoji) => ({ cat, emoji })));
      const recent = (localStorage.getItem("gtx_recent_emojis") || "").split(" ").filter(Boolean).map((emoji) => ({ cat: "recent", emoji }));
      let items = category === "recent" ? recent : all.filter((item) => item.cat === category);
      if (search) items = all.filter((item) => item.emoji.includes(search) || item.cat.includes(search.toLowerCase()));
      grid.innerHTML = items.map(({ emoji }) => `<button type="button" onclick='insertEmoji(${JSON.stringify(emoji)})' class="p-1.5 rounded-lg hover:bg-white/10 text-xl">${emoji}</button>`).join("") || `<div class="col-span-full text-xs opacity-60 text-center py-3">No emoji found.</div>`;
    }

    window.filterEmojis = (search) => renderEmojiGrid(currentEmojiCategory, String(search || "").trim());

    // Preserve original core message mute behavior while keeping sound toggle.
    const originalPlaySynthPop = playSynthPop;
    playSynthPop = function(freq = 580, duration = 0.06) {
      if (activeConversationId && mutedChatMap[activeConversationId]) return;
      originalPlaySynthPop(freq, duration);
    };

    // Ensure legacy 1:1 chats are represented as contacts without deleting data.
    const originalRenderConversationList = renderConversationList;
    if (typeof originalRenderConversationList === "function") {
      // The existing renderer remains authoritative; refresh group and contacts
      // views whenever the conversation cache changes.
      const refreshDirectoryViews = () => {
        if (currentSidebarSection === "groups") renderGroupsDirectory();
      };
      const oldRender = renderConversationList;
      renderConversationList = function() {
        oldRender();
        refreshDirectoryViews();
      };
    }

    // Finish application startup and expose safe UI utilities.
    window.copyRulesToClipboard = async () => {
      try {
        await navigator.clipboard.writeText(RTDB_RULES_JSON);
        showToast("Realtime Database rules copied.");
      } catch (_) {
        const ta = document.createElement("textarea");
        ta.value = RTDB_RULES_JSON;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        showToast("Realtime Database rules copied.");
      }
    };

    window.openModal = (id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove("hidden");
    };
    window.closeModal = (id) => {
      const el = document.getElementById(id);
      if (el) el.classList.add("hidden");
    };

    window.closeMobileChat = () => {
      document.getElementById("chatPanel")?.classList.add("hidden");
      document.getElementById("sidebarPanel")?.classList.remove("hidden");
      if (window.innerWidth >= 768) {
        document.getElementById("sidebarPanel")?.classList.remove("hidden");
        document.getElementById("chatPanel")?.classList.remove("hidden");
      }
    };

    window.toggleChatOptionsMenu = () => {
      document.getElementById("chatOptionsMenu")?.classList.toggle("hidden");
    };

    window.handleHeaderTitleClick = () => {
      const conv = conversationsCache[activeConversationId];
      if (conv?.isGroup) openGroupInfoModal();
      else if (conv) showToast("Contact details are available in Contacts.");
    };

    // Restore a few mobile / composer helpers used by the current HTML.
    window.preventBlur = (event) => { if (event && event.cancelable) event.preventDefault(); };
    window.handleSendPointerDown = (event) => {
      if (event && event.cancelable) event.preventDefault();
      if (sendHandledByPointer) return;
      sendHandledByPointer = true;
      if (typeof window.handleSendMessage === "function") window.handleSendMessage();
      const input = document.getElementById("messageInput");
      if (input) input.focus({ preventScroll: true });
      setTimeout(() => { sendHandledByPointer = false; }, 350);
    };
    window.handleSendButtonClick = (event) => {
      if (event && event.cancelable) event.preventDefault();
      if (sendHandledByPointer) return;
      if (typeof window.handleSendMessage === "function") window.handleSendMessage();
      const input = document.getElementById("messageInput");
      if (input) input.focus({ preventScroll: true });
    };
    window.handleInputTyping = (textarea) => {
      if (typeof window.autoResizeTextarea === "function") window.autoResizeTextarea(textarea);
      if (!activeConversationId || !currentUser) return;
      const persona = myIdentities[defaultIdentityId] || Object.values(myIdentities)[0];
      const typingRef = ref(db, `conversations/${activeConversationId}/typing/${currentUser.uid}`);
      set(typingRef, persona ? persona.displayName : "Someone").catch((err) => reportDatabaseError("typing status", err));
      if (typingTimeout) clearTimeout(typingTimeout);
      typingTimeout = setTimeout(() => {
        set(typingRef, null).catch(() => {});
      }, 3000);
    };

    window.openFriendsModal = async (tab = "friends") => {
      openModal("friendsModal");
      await loadDirectoryUsersCache();
      switchFriendsTab(tab);
    };

    // Identity edit modal opens the existing identity form in edit mode.
    window.openEditCurrentIdentityModal = () => {
      const id = defaultIdentityId || Object.keys(myIdentities)[0];
      if (!id || !myIdentities[id]) {
        showToast("Your identity is still loading.");
        return;
      }
      window.populateEditIdentity(id);
      openModal("identitiesModal");
    };

    // Remove friend without deleting their chat history.
    window.handleRemoveFriend = async () => {
      const conv = conversationsCache[activeConversationId];
      if (!conv || conv.isGroup) {
        showToast("Open a private conversation to remove a friend.");
        return;
      }
      const otherUid = Object.keys(conv.participants || {}).find((uid) => uid !== currentUser?.uid);
      if (!otherUid || !confirm("Remove this contact? Existing chat history will remain.")) return;
      try {
        const updates = {};
        updates[`users/${currentUser.uid}/friends/${otherUid}`] = null;
        updates[`users/${otherUid}/friends/${currentUser.uid}`] = null;
        await update(ref(db), updates);
        delete myFriendsMap[otherUid];
        showToast("Contact removed. Existing conversation preserved.");
        renderFriendsModalContent();
      } catch (err) { reportDatabaseError("remove friend", err); }
    };

    // Remove the selected chat from this account only; never delete shared history.
    window.handleDeleteChatForMe = async () => {
      const conv = conversationsCache[activeConversationId];
      if (!conv || !currentUser) return;
      if (!confirm("Remove this conversation from your chat list? The other participant's history will remain.")) return;
      try {
        await set(ref(db, `users/${currentUser.uid}/conversations/${activeConversationId}`), null);
        if (activeMessageUnsub) { activeMessageUnsub(); activeMessageUnsub = null; }
        delete conversationsCache[activeConversationId];
        activeConversationId = null;
        sessionStorage.removeItem("gtx_active_conv");
        document.getElementById("activeChatView")?.classList.add("hidden");
        document.getElementById("emptyChatState")?.classList.remove("hidden");
        renderConversationList();
        closeMobileChat();
        showToast("Chat removed from your list.");
      } catch (err) { reportDatabaseError("delete chat for me", err); }
    };

    // Inline HTML event handlers execute in the page scope, so expose this module function.
    window.openGroupInfoModal = () => openGroupInfoModal();

    // Close the module only after all restored functions are defined.
  
    // ================= GTX 1.6 ADDITIONS =================
    const gtx12BlockedCache = {};
    const gtx12MessageCache = {};
    function gtx12EnsureModal(id, title, body) {
      let el = document.getElementById(id);
      if (!el) { el = document.createElement('div'); el.id=id; el.className='fixed inset-0 z-[95] bg-black/75 backdrop-blur-md flex items-center justify-center p-4'; el.innerHTML=`<div class="gtx-panel border rounded-3xl p-5 w-full max-w-lg max-h-[88dvh] overflow-y-auto"><div class="flex justify-between items-center mb-4"><h3 class="font-black text-lg">${title}</h3><button class="gtx-card rounded-xl w-9 h-9" onclick="document.getElementById('${id}').classList.add('hidden')">×</button></div><div>${body}</div></div>`; document.body.appendChild(el); }
      el.classList.remove('hidden'); return el;
    }
    window.blockActiveUser = async () => {
      if (!currentUser || !activeConversationId) return;
      const conv=conversationsCache[activeConversationId];
      if (!conv || conv.isGroup) { showToast('Blocking is available in one-to-one chats.'); return; }
      const target=Object.keys(conv.participants||{}).find(uid=>uid!==currentUser.uid);
      if(!target) { showToast('Could not identify this chat user.'); return; }
      if(target === GTX_ADMIN_UID) { showToast('The GTX administrator account cannot be blocked.'); return; }
      if(!confirm('Block this user? You will no longer be able to exchange messages or friend requests.')) return;
      try {
        const now=Date.now();
        const updates={};
        updates[`users/${currentUser.uid}/blockedUsers/${target}`]={blockedAt:now};
        // Conversation-level block marker lets database rules reject further message writes.
        updates[`conversations/${activeConversationId}/blockedBy/${currentUser.uid}`]={targetUid:target,blockedAt:now};
        await update(ref(db),updates);
        gtx12BlockedCache[target]=true;
        const sendBtn=document.getElementById('sendMessageBtn'); if(sendBtn) sendBtn.disabled=true;
        showToast('User blocked. Message sending is disabled for this conversation.');
      } catch(e){ reportDatabaseError('blockUser',e); }
    };
    window.openBlockedUsers = async () => {
      if(!currentUser) return;
      try { const snap=await get(ref(db,`users/${currentUser.uid}/blockedUsers`)); const entries=Object.entries(snap.val()||{});
        const rows=await Promise.all(entries.map(async ([uid])=>{let label=uid.slice(0,10);try{const u=await get(ref(db,`users/${uid}/defaultIdentityId`));if(u.exists()){const i=await get(ref(db,`identities/${u.val()}`));if(i.exists())label=(i.val().displayName||label)+' (@'+(i.val().username||'user')+')';}}catch{}return `<div class="flex justify-between items-center gap-2 p-3 rounded-xl gtx-card"><span class="text-sm">${escapeHtml(label)}</span><button class="px-3 py-2 rounded-lg gtx-accent-bg text-xs font-bold" onclick="unblockUser('${uid}')">Unblock</button></div>`;}));
        gtx12EnsureModal('gtx12BlockedModal','Blocked users',`<div class="space-y-2">${rows.join('')||'<p class="text-sm opacity-70">You have not blocked anyone.</p>'}</div>`);
      } catch(e){reportDatabaseError('blockedUsers',e);}
    };
    window.unblockUser = async uid => {
      try {
        await set(ref(db,`users/${currentUser.uid}/blockedUsers/${uid}`),null);
        // Clear only this user's block marker on conversations with that user.
        const jobs=[];
        Object.entries(conversationsCache||{}).forEach(([cid,c])=>{
          if(c && !c.isGroup && c.participants?.[currentUser.uid] && c.participants?.[uid])
            jobs.push(set(ref(db,`conversations/${cid}/blockedBy/${currentUser.uid}`),null));
        });
        await Promise.all(jobs);
        delete gtx12BlockedCache[uid]; showToast('User unblocked.'); openBlockedUsers();
      } catch(e){reportDatabaseError('unblockUser',e);}
    };
    window.editOwnMessage = async messageId => {
      if(!activeConversationId||!currentUser)return;
      try{const snap=await get(ref(db,`messages/${activeConversationId}/${messageId}`));if(!snap.exists())return;const m=snap.val();if(m.senderUid!==currentUser.uid||m.deleted)return;
        if(m.envelope20){showToast("Previous message cannot be edited.");return;}const value=prompt('Edit your message:',m.text||'');if(value===null)return;if(!value.trim()){showToast('Message cannot be empty.');return;}
        await update(ref(db,`messages/${activeConversationId}/${messageId}`),{text:value.trim(),edited:true,editedAt:Date.now()});showToast('Message edited.');
      }catch(e){reportDatabaseError('editMessage',e);}
    };
    window.openPasswordChange = () => gtx12EnsureModal('gtx12PasswordModal','Change password',`<form id="gtx12PasswordForm" class="space-y-3"><input id="gtx12CurrentPass" type="password" autocomplete="current-password" required placeholder="Current password" class="w-full p-3 rounded-xl gtx-pill-input"><input id="gtx12NewPass" type="password" autocomplete="new-password" required placeholder="New password" class="w-full p-3 rounded-xl gtx-pill-input"><input id="gtx12ConfirmPass" type="password" autocomplete="new-password" required placeholder="Confirm new password" class="w-full p-3 rounded-xl gtx-pill-input"><p class="text-xs opacity-70">At least 8 characters, including uppercase, lowercase and a special character.</p><button class="w-full p-3 rounded-xl gtx-accent-bg font-bold">Update password</button></form>`).querySelector('#gtx12PasswordForm').onsubmit=async e=>{e.preventDefault();const a=document.getElementById('gtx12CurrentPass').value,b=document.getElementById('gtx12NewPass').value,c=document.getElementById('gtx12ConfirmPass').value;if(!/^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/.test(b)){showToast('Password does not meet requirements.');return;}if(b!==c){showToast('New passwords do not match.');return;}try{const credential=EmailAuthProvider.credential(currentUser.email,a);await reauthenticateWithCredential(currentUser,credential);await updatePassword(currentUser,b);showToast('Password updated successfully.');document.getElementById('gtx12PasswordModal').classList.add('hidden');}catch(err){showToast(err.message||'Could not update password.');}};
    window.openDeveloperPage = () => gtx12EnsureModal('gtx12DeveloperModal','About GTX Messenger',`<div class="text-center space-y-3"><div class="mx-auto w-20 h-20 rounded-3xl gtx-accent-bg grid place-items-center text-2xl font-black">GTX</div><h2 class="text-2xl font-black">Made by Garry</h2><p class="text-sm opacity-75">@Garry · Administrator</p><p class="text-sm">GTX Messenger is developed and maintained by Garry. The administrator may moderate accounts that violate platform rules.</p><p class="text-xs opacity-60">GTX Messenger 2.1</p></div>`);
    // Profile view is opened by clicking the chat title; keep the existing title navigation behaviour and enrich it.
    const gtx12OriginalHeaderTitleClick=window.handleHeaderTitleClick;
    window.handleHeaderTitleClick=()=>{const conv=conversationsCache[activeConversationId];if(conv?.isGroup){if(typeof gtx12OriginalHeaderTitleClick==='function')gtx12OriginalHeaderTitleClick();return;}const uid=Object.keys(conv?.participants||{}).find(x=>x!==currentUser?.uid);if(uid)window.openPublicProfile(uid);};
    window.openPublicProfile=async uid=>{try{const us=await get(ref(db,`users/${uid}/defaultIdentityId`));if(!us.exists())return;const is=await get(ref(db,`identities/${us.val()}`));if(!is.exists())return;const p=is.val();const status=await get(ref(db,`users/${uid}/status`));const online=status.val()?.state==='online';gtx12EnsureModal('gtx12ProfileModal', 'Profile',`<div class="text-center space-y-3"><img src="${escapeHtml(getAvatar(p.photoURL,p.username))}" class="w-24 h-24 rounded-full mx-auto object-cover border-2 gtx-accent-border"><h2 class="text-xl font-black">${escapeHtml(p.displayName||'GTX User')}</h2><p class="text-sm opacity-70">@${escapeHtml(p.username||'')}</p><p class="text-xs ${online?'text-emerald-400':'opacity-60'}">${online?'● Online':'Last seen '+(status.val()?.lastChanged?new Date(status.val().lastChanged).toLocaleString():'unavailable')}</p><div class="gtx-card rounded-xl p-3 text-left"><b class="text-xs gtx-accent-text">Status</b><p class="text-sm">${escapeHtml(p.statusText||'No status')}</p><b class="text-xs gtx-accent-text block mt-3">Biography</b><p class="text-sm">${escapeHtml(p.bio||'No biography added.')}</p></div></div>`);}catch(e){reportDatabaseError('profile',e);}};
    // Update message renderer with Edited marker using the existing safe renderer output.
    const gtx12OriginalRenderMessages=renderMessages;
    renderMessages=function(msgs){gtx12OriginalRenderMessages(msgs);document.querySelectorAll('.chat-message-row').forEach((row,i)=>{const m=msgs[i];if(m?.edited){const body=row.querySelector('.message-body');if(body){const tag=document.createElement('span');tag.className='ml-2 text-[9px] opacity-60';tag.textContent='(edited)';body.appendChild(tag);}}});};
    // New message sound for incoming messages; only play when the page is visible and chat isn't muted.
    let gtx12SeenLatest={};
    const gtx12OriginalRender=renderMessages;
    // Enforce the block list in the client before friend-request/message writes.
    const gtx12OriginalSendFriendRequest = window.sendFriendRequest;
    window.sendFriendRequest = async targetUser => {
      if (!currentUser || !targetUser?.ownerUid) return;
      const targetUid=targetUser.ownerUid;
      try {
        const [mine,theirs]=await Promise.all([
          get(ref(db,`users/${currentUser.uid}/blockedUsers/${targetUid}`)),
          get(ref(db,`users/${targetUid}/blockedUsers/${currentUser.uid}`))
        ]);
        if(mine.exists() || theirs.exists()) { showToast('Friend request unavailable: one of these users has blocked the other.'); return; }
      } catch(e) { reportDatabaseError('checkBlockBeforeRequest',e); return; }
      return gtx12OriginalSendFriendRequest(targetUser);
    };
    const gtx12OriginalSendMessage = window.handleSendMessage;
    window.handleSendMessage = async (...args) => {
      if (!currentUser || !activeConversationId) return;
      const conv=conversationsCache[activeConversationId];
      const otherUid=Object.keys(conv?.participants||{}).find(uid=>uid!==currentUser.uid);
      if(otherUid && !conv?.isGroup) {
        try {
          const [mine,theirs,marker]=await Promise.all([
            get(ref(db,`users/${currentUser.uid}/blockedUsers/${otherUid}`)),
            get(ref(db,`users/${otherUid}/blockedUsers/${currentUser.uid}`)),
            get(ref(db,`conversations/${activeConversationId}/blockedBy`))
          ]);
          if(mine.exists() || theirs.exists() || marker.exists()) { showToast('You cannot send messages in this blocked conversation.'); return; }
        } catch(e) { reportDatabaseError('checkBlockBeforeMessage',e); return; }
      }
      return gtx12OriginalSendMessage(...args);
    };
    // Preserve app's existing presence implementation; it already uses .info/connected and onDisconnect.
    document.title='GTX Messenger 2.1';
    document.body.classList.add('gtx12-enhanced');


    // ================= GTX MESSENGER 1.6 FEATURES =================
    const GTX14_VERSION = "1.8";
    let gtx14LoadedMessages = [];
    let gtx14SearchTerm = "";
    let gtx14SendLock = false;

    // Message search works against the currently loaded recent conversation messages.
    window.gtx14ApplySearch = (value) => {
      gtx14SearchTerm = String(value || "").trim().toLowerCase();
      const filtered = !gtx14SearchTerm ? gtx14LoadedMessages : gtx14LoadedMessages.filter(m => String(m.text || "").toLowerCase().includes(gtx14SearchTerm) || String(m.senderDisplayName || "").toLowerCase().includes(gtx14SearchTerm));
      renderMessages(filtered);
      if (gtx14SearchTerm) showToast(`${filtered.length} matching message(s) in loaded messages.`);
    };

    // Extend the existing renderer without replacing its existing reply/reaction/edit/delete actions.
    const gtx14BaseRenderMessages = renderMessages;
    renderMessages = function(msgs) {
      gtx14LoadedMessages = Array.isArray(msgs) ? msgs.slice() : [];
      const term = gtx14SearchTerm;
      const visible = term ? gtx14LoadedMessages.filter(m => String(m.text || "").toLowerCase().includes(term) || String(m.senderDisplayName || "").toLowerCase().includes(term)) : gtx14LoadedMessages;
      gtx14BaseRenderMessages(visible);
      const container = document.getElementById("messagesContainer");
      if (!container) return;
      container.querySelectorAll(".chat-message-row").forEach((row, i) => {
        const m = visible[i]; if (!m) return;
        const actions = row.querySelector(".chat-message-actions > div:last-child");
        if (actions && !actions.querySelector(`[data-gtx14-pin="${m.messageId}"]`)) {
          const pin = document.createElement("button"); pin.type="button"; pin.dataset.gtx14Pin=m.messageId;
          pin.className="hover:underline"; pin.textContent=m.pinned ? "Unpin" : "Pin";
          pin.onclick=()=>window.gtx14TogglePin(m.messageId, !!m.pinned);
          actions.prepend(pin);
        }
        if (m.pinned) { const bubble=row.querySelector(".chat-message-bubble"); if(bubble && !bubble.querySelector(".gtx14-pinned-label")){const tag=document.createElement("div");tag.className="gtx14-pinned-label text-[9px] font-bold opacity-80 mb-1";tag.textContent="📌 Pinned message";bubble.prepend(tag);} }
      });
      gtx14RenderPinnedPanel();
    };

    window.gtx14TogglePin = async (messageId, currentlyPinned) => {
      if (!currentUser || !activeConversationId) return;
      try {
        await update(ref(db, `messages/${activeConversationId}/${messageId}`), { pinned: !currentlyPinned, pinnedBy: !currentlyPinned ? currentUser.uid : null, pinnedAt: !currentlyPinned ? Date.now() : null });
        showToast(currentlyPinned ? "Message unpinned." : "Message pinned.");
      } catch (e) { reportDatabaseError("pinMessage", e); }
    };
    function gtx14RenderPinnedPanel() {
      const panel=document.getElementById("gtx14PinnedPanel"); if(!panel)return;
      const pinned=gtx14LoadedMessages.filter(m=>m.pinned);
      if(!pinned.length){panel.classList.add("hidden");panel.innerHTML="";return;}
      panel.classList.remove("hidden");
      panel.innerHTML=`<div class="font-extrabold gtx-accent-text mb-1">📌 Pinned messages (${pinned.length})</div>`+pinned.slice(-3).map(m=>`<div class="truncate opacity-85">${escapeHtml(m.senderDisplayName||"User")}: ${escapeHtml(m.text||"")}</div>`).join("");
    }

    // Profile status is stored on the active identity record, so each identity can have its own status.
    window.gtx14EditStatus = async () => {
      const identityId = document.getElementById("chatPersonaSelect")?.value || defaultIdentityId;
      const persona = myIdentities[identityId] || Object.values(myIdentities)[0];
      if (!persona) { showToast("No active identity found."); return; }
      const next = prompt("Set your profile status (maximum 80 characters):", persona.statusText || "");
      if (next === null) return;
      const value = next.trim().slice(0,80);
      try { await update(ref(db, `identities/${persona.identityId}`), { statusText: value }); persona.statusText=value; showToast("Profile status updated."); }
      catch(e){reportDatabaseError("updateProfileStatus",e);}
    };

    // Presence visibility preferences. The profile renderer below respects these preferences for non-owners.
    window.gtx14PrivacySettings = async () => {
      if(!currentUser)return;
      try {
        const snap=await get(ref(db,`users/${currentUser.uid}/preferences/privacy`));
        const prefs=snap.val()||{};
        const online=prompt("Who can see your online status? Enter: everyone, contacts, or nobody",prefs.online||"everyone");
        if(online===null)return;
        const last=prompt("Who can see your last seen? Enter: everyone, contacts, or nobody",prefs.lastSeen||"everyone");
        if(last===null)return;
        const valid=v=>["everyone","contacts","nobody"].includes(String(v).toLowerCase().trim());
        if(!valid(online)||!valid(last)){showToast("Use everyone, contacts, or nobody.");return;}
        await update(ref(db,`users/${currentUser.uid}/preferences/privacy`),{online:String(online).toLowerCase().trim(),lastSeen:String(last).toLowerCase().trim()});
        showToast("Online privacy settings saved.");
      }catch(e){reportDatabaseError("privacySettings",e);}
    };

    // Upgrade public profile presence display to respect the target user's visibility preferences.
    const gtx14PreviousOpenProfile = window.openPublicProfile;
    window.openPublicProfile = async uid => {
      try {
        const [identityRefSnap,statusSnap,prefsSnap] = await Promise.all([
          get(ref(db,`users/${uid}/defaultIdentityId`)),get(ref(db,`users/${uid}/status`)),get(ref(db,`users/${uid}/preferences/privacy`))
        ]);
        if(!identityRefSnap.exists())return;
        const identitySnap=await get(ref(db,`identities/${identityRefSnap.val()}`)); if(!identitySnap.exists())return;
        const p=identitySnap.val(), presence=statusSnap.val()||{}, prefs=prefsSnap.val()||{};
        let allowedOnline=true, allowedLast=true;
        if(uid!==currentUser?.uid){
          const isContact=!!(conversationsCache && Object.values(conversationsCache).some(c=>c?.participants?.[uid]));
          allowedOnline=(prefs.online||"everyone")==="everyone" || ((prefs.online||"everyone")==="contacts" && isContact);
          allowedLast=(prefs.lastSeen||"everyone")==="everyone" || ((prefs.lastSeen||"everyone")==="contacts" && isContact);
        }
        const presenceText=presence.state==="online"?(allowedOnline?"● Online":"Presence hidden"):(allowedLast&&presence.lastChanged?`Last seen ${new Date(presence.lastChanged).toLocaleString()}`:"Last seen hidden");
        gtx12EnsureModal("gtx12ProfileModal","Profile",`<div class="text-center space-y-3"><img src="${escapeHtml(getAvatar(p.photoURL,p.username))}" class="w-24 h-24 rounded-full mx-auto object-cover border-2 gtx-accent-border"><h2 class="text-xl font-black">${escapeHtml(p.displayName||"GTX User")}</h2><p class="text-sm opacity-70">@${escapeHtml(p.username||"")}</p><p class="text-xs ${presence.state==="online"&&allowedOnline?"text-emerald-400":"opacity-60"}">${escapeHtml(presenceText)}</p><div class="gtx-card rounded-xl p-3 text-left"><b class="text-xs gtx-accent-text">Status</b><p class="text-sm">${escapeHtml(p.statusText||"No status")}</p><b class="text-xs gtx-accent-text block mt-3">Biography</b><p class="text-sm">${escapeHtml(p.bio||"No biography added.")}</p></div></div>`);
      } catch(e){reportDatabaseError("profile",e);}
    };

    // Add useful aggregate counts to the existing administrator overview.
    const gtx14OriginalOpenAdmin = window.openAdminPanelModal;
    window.openAdminPanelModal = () => {
      gtx14OriginalOpenAdmin();
      if(!isCurrentUserAdmin)return;
      gtx14LoadAdminStats();
    };
    async function gtx14LoadAdminStats(){
      try{
        const [usersSnap,convsSnap,msgsSnap]=await Promise.all([get(ref(db,"users")),get(ref(db,"conversations")),get(ref(db,"messages"))]);
        const users=usersSnap.val()||{},convs=convsSnap.val()||{},messages=msgsSnap.val()||{};
        const online=Object.values(users).filter(u=>u?.status?.state==="online").length;
        const totalMessages=Object.values(messages).reduce((sum,thread)=>sum+Object.keys(thread||{}).length,0);
        const row=document.querySelector("#adminPanelModal .grid.grid-cols-2");
        if(row){
          let extra=document.getElementById("gtx14AdminStats");
          if(!extra){extra=document.createElement("div");extra.id="gtx14AdminStats";extra.className="grid grid-cols-2 gap-2.5 my-2 shrink-0";row.parentNode.insertBefore(extra,row.nextSibling);}
          extra.innerHTML=`<div class="p-3 rounded-2xl gtx-card"><div class="text-[10px] uppercase opacity-70 font-bold">Online users</div><div class="text-xl font-black text-emerald-400 mt-0.5">${online}</div></div><div class="p-3 rounded-2xl gtx-card"><div class="text-[10px] uppercase opacity-70 font-bold">Total messages</div><div class="text-xl font-black gtx-accent-text mt-0.5">${totalMessages}</div></div>`;
        }
      }catch(e){console.warn("GTX 1.6 admin statistics unavailable",e);showToast("Some statistics could not be loaded. Check administrator database permissions.");}
    }

    // Lightweight duplicate-submit guard; always releases after the existing send handler settles.
    const gtx14OriginalSend = window.handleSendMessage;
    window.handleSendMessage = async (...args) => {
      if(gtx14SendLock)return;
      gtx14SendLock=true;
      try{return await gtx14OriginalSend(...args);}finally{gtx14SendLock=false;}
    };

    // Version 1.6 announcement acknowledgement is separate from previous release acknowledgements.
    const gtx14OriginalAcknowledge = window.acknowledgeUpdateAnnouncement;
    window.acknowledgeUpdateAnnouncement = async () => {
      try { if(currentUser) await update(ref(db,`users/${currentUser.uid}/announcements`),{v1_6:true}); } catch(_) {}
      try { if(currentUser) localStorage.setItem(`gtx_v1_6_ack_${currentUser.uid}`,"1"); } catch(_) {}
      closeModal("updateAnnouncementModal");
    };
    document.title="GTX Messenger 2.1";
    document.body.classList.add("gtx14-enhanced");



    // ================= GTX MESSENGER 2.1 =================
    const GTX18_TERMS_VERSION = "2_1-2026-12-15";
    let gtx18MediaRecorder = null;
    let gtx18AudioChunks = [];
    let gtx18Recording = false;
    let gtx18MailboxUnsub = null;

    document.getElementById("gtx18TermsCheck")?.addEventListener("change", e => {
      const b=document.getElementById("gtx18TermsAcceptBtn"); if(b){b.disabled=!e.target.checked;b.classList.toggle("opacity-50",!e.target.checked);}
    });
    async function gtx18EnsureTermsAccepted(user){
      const accepted=await get(ref(db,`users/${user.uid}/termsAcceptance/${GTX18_TERMS_VERSION}`));
      if(!accepted.exists()){ document.getElementById("gtx18TermsCheck").checked=false; document.getElementById("gtx18TermsAcceptBtn").disabled=true; document.getElementById("gtx18TermsModal").classList.remove("hidden"); }
    }
    window.gtx18AcceptTerms=async()=>{
      if(!currentUser || !document.getElementById("gtx18TermsCheck").checked)return;
      try{await set(ref(db,`users/${currentUser.uid}/termsAcceptance/${GTX18_TERMS_VERSION}`),{accepted:true,version:GTX18_TERMS_VERSION,acceptedAt:Date.now(),disclosure:"no_end_to_end_encryption_disclosed"});document.getElementById("gtx18TermsModal").classList.add("hidden");showToast("Terms accepted. Welcome to GTX Messenger 2.1.");}
      catch(e){reportDatabaseError("terms acceptance",e);showToast("Could not save acceptance. Please check Firebase rules.");}
    };

    window.gtx18ToggleVoiceRecording=()=>showToast("Voice messaging disabled in 2.0");
    // Admin identity badge is public and informational; authorization still uses trusted UIDs/claims.
    window.gtx18IsAdminUid=uid=>GTX_ADMIN_UIDS.includes(uid);
    window.gtx18AdminBadge=uid=>window.gtx18IsAdminUid(uid)?'<span class="ml-1 px-1.5 py-0.5 rounded-md bg-purple-500/20 border border-purple-400/40 text-purple-300 text-[9px] font-black">ADMIN ✓</span>':'';
    const gtx18BaseRender=renderMessages;
    renderMessages=function(list){gtx18BaseRender(list);document.querySelectorAll("#messagesContainer .chat-message-row").forEach((row,i)=>{const m=list[i];if(!m)return;const name=row.querySelector(".chat-message-meta .font-extrabold");if(name&&window.gtx18IsAdminUid(m.senderUid)&&!name.parentElement.querySelector(".gtx18-admin-badge")){const b=document.createElement("span");b.className="gtx18-admin-badge ml-1 px-1.5 py-0.5 rounded-md bg-purple-500/20 border border-purple-400/40 text-purple-300 text-[9px] font-black";b.textContent="ADMIN ✓";name.after(b);}});};

    // Mailbox: users read only their own inbox; admins can send service notices.
    function gtx18SubscribeMailbox(uid){if(gtx18MailboxUnsub)gtx18MailboxUnsub();gtx18MailboxUnsub=onValue(ref(db,`adminMailbox/${uid}`),snap=>{const items=Object.entries(snap.val()||{}).map(([id,v])=>({id,...v})).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));const unread=items.filter(x=>!x.readAt);if(unread.length)showToast(`You have ${unread.length} new GTX mailbox message(s).`);},e=>reportDatabaseError("mailbox listener",e));}
    window.gtx18OpenMailbox=async()=>{if(!currentUser)return;const box=document.getElementById("gtx18MailboxItems");box.innerHTML='<div class="opacity-60 p-3">Loading mailbox…</div>';openModal("gtx18MailboxModal");try{const snap=await get(ref(db,`adminMailbox/${currentUser.uid}`));const items=Object.entries(snap.val()||{}).map(([id,v])=>({id,...v})).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));box.innerHTML=items.map(m=>`<article class="p-3 rounded-xl gtx-card"><div class="flex justify-between gap-2"><b>${escapeHtml(m.subject||"GTX notice")}</b><span class="opacity-60">${new Date(m.createdAt||Date.now()).toLocaleString()}</span></div><p class="mt-2 whitespace-pre-wrap">${escapeHtml(m.body||"")}</p><div class="mt-2 text-[10px] opacity-60">From verified GTX administration</div></article>`).join("")||'<div class="p-4 opacity-60">Your mailbox is empty.</div>';}catch(e){reportDatabaseError("open mailbox",e);}};

    // Admin moderation actions. All writes are logged; user tags are explicitly moderation labels.
    window.gtx18ResolveReport=async reportId=>{if(!isCurrentUserAdmin||!currentUser)return;const note=(prompt("Resolution note to send to the reporter:")||"").trim().slice(0,1000);if(note.length<3){showToast("Enter a short resolution note.");return;}try{const snap=await get(ref(db,`reports/${reportId}`));if(!snap.exists())return;const report=snap.val(),now=Date.now(),updates={};updates[`reports/${reportId}/status`]="resolved";updates[`reports/${reportId}/resolvedAt`]=now;updates[`reports/${reportId}/resolvedBy`]=currentUser.uid;updates[`reports/${reportId}/resolutionNote`]=note;const noticeId=push(ref(db,`adminMailbox/${report.reporterUid}`)).key;updates[`adminMailbox/${report.reporterUid}/${noticeId}`]={subject:"Your GTX report has been resolved",body:`Your report (${report.reason||"Safety report"}) has been marked resolved.

${note}`,createdAt:now,fromAdminUid:currentUser.uid,reportId};const logId=push(ref(db,"adminAuditLogs")).key;updates[`adminAuditLogs/${logId}`]={action:"REPORT_RESOLVED",reportId,targetUid:report.reporterUid,adminUid:currentUser.uid,reason:note,createdAt:now};await update(ref(db),updates);showToast("Report resolved; reporter notified in their mailbox.");window.switchAdminTab("reports");}catch(e){reportDatabaseError("resolve report",e);}};
    window.gtx18SetUserTag=async uid=>{if(!isCurrentUserAdmin||!currentUser||!uid||GTX_ADMIN_UIDS.includes(uid))return;const tag=prompt("Set moderation tag: friendly, neutral, or caution", "neutral");if(!tag)return;const allowed=["friendly","neutral","caution"];if(!allowed.includes(tag.toLowerCase())){showToast("Choose friendly, neutral, or caution.");return;}const note=(prompt("Optional moderation context (not a public character judgement):")||"").slice(0,500);try{const now=Date.now(),updates={};updates[`adminUserTags/${uid}`]={tag:tag.toLowerCase(),note,updatedAt:now,updatedBy:currentUser.uid};const id=push(ref(db,"adminAuditLogs")).key;updates[`adminAuditLogs/${id}`]={action:"USER_MODERATION_TAG_UPDATED",targetUid:uid,adminUid:currentUser.uid,reason:tag.toLowerCase(),createdAt:now};await update(ref(db),updates);showToast("User moderation tag saved.");window.switchAdminTab("users");}catch(e){reportDatabaseError("user tag",e);}};
    window.gtx18SendMailbox=async()=>{if(!isCurrentUserAdmin||!currentUser)return;const uid=(document.getElementById("gtx18MailUid")?.value||"").trim(),subject=(document.getElementById("gtx18MailSubject")?.value||"").trim().slice(0,120),body=(document.getElementById("gtx18MailBody")?.value||"").trim().slice(0,3000);if(!uid||!subject||!body){showToast("Enter recipient UID, subject and message.");return;}try{const id=push(ref(db,`adminMailbox/${uid}`)).key,now=Date.now(),updates={};updates[`adminMailbox/${uid}/${id}`]={subject,body,createdAt:now,fromAdminUid:currentUser.uid};const logId=push(ref(db,"adminAuditLogs")).key;updates[`adminAuditLogs/${logId}`]={action:"ADMIN_MAIL_SENT",targetUid:uid,adminUid:currentUser.uid,reason:subject,createdAt:now};await update(ref(db),updates);showToast("Mailbox message sent.");document.getElementById("gtx18MailSubject").value="";document.getElementById("gtx18MailBody").value="";}catch(e){reportDatabaseError("send admin mailbox",e);}};

    // Private conversation inspection is disabled.
    window.gtx18InspectConversation=()=>showToast("Conversation review disabled");

    // Extend existing admin tabs without replacing existing moderation tools.
    const gtx18BaseAdminRender=window.renderAdminActiveTab;
    window.renderAdminActiveTab=async tab=>{
      if(tab==="mailbox"){if(!isCurrentUserAdmin)return;document.getElementById("adminPanelContent").innerHTML=`<div class="gtx-card rounded-2xl p-4 space-y-3"><h3 class="font-bold text-sm">Send official mailbox message</h3><p class="text-[11px] opacity-70">Messages are delivered to the user's GTX mailbox, not their personal conversation.</p><input id="gtx18MailUid" placeholder="Recipient Firebase UID" class="w-full px-3 py-2 rounded-xl gtx-pill-input text-xs"><input id="gtx18MailSubject" maxlength="120" placeholder="Subject" class="w-full px-3 py-2 rounded-xl gtx-pill-input text-xs"><textarea id="gtx18MailBody" maxlength="3000" rows="5" placeholder="Write the official notice…" class="w-full px-3 py-2 rounded-xl gtx-pill-input text-xs"></textarea><button onclick="gtx18SendMailbox()" class="px-4 py-2 rounded-xl gtx-accent-bg text-xs font-bold">Send mailbox message</button></div>`;return;}
      await gtx18BaseAdminRender(tab);
      if(tab==="users"){const c=document.getElementById("adminPanelContent");c.querySelectorAll(".gtx-card").forEach(card=>{const uid=card.querySelector(".opacity-60")?.textContent?.trim();if(!uid)return;const b=document.createElement("button");b.className="shrink-0 px-2 py-2 rounded-xl gtx-card text-[10px] text-cyan-300";b.textContent="Tag";b.onclick=()=>window.gtx18SetUserTag(uid);card.appendChild(b);const badge=document.createElement("span");badge.className="text-[10px] opacity-70";badge.textContent="Moderation tag: manage";card.querySelector(".min-w-0")?.appendChild(badge);});}
      if(tab==="reports"){const c=document.getElementById("adminPanelContent");const snap=await get(ref(db,"reports"));const reports=Object.values(snap.val()||{});c.innerHTML=reports.slice(-100).reverse().map(r=>`<div class="p-3 rounded-xl gtx-card"><div class="flex justify-between gap-2"><b class="text-xs">${escapeHtml(r.reason||"Report")}</b><span class="text-[10px] ${r.status==="resolved"?"text-emerald-400":"text-amber-300"}">${escapeHtml(r.status||"open")}</span></div><div class="text-[11px] mt-1">${escapeHtml(r.details||"No details supplied")}</div><div class="text-[10px] opacity-60 mt-1">Reporter ${escapeHtml(r.reporterUid||"unknown")} • ${new Date(r.createdAt||Date.now()).toLocaleString()}</div>${r.status!=="resolved"?`<button onclick="gtx18ResolveReport('${r.reportId}')" class="mt-2 px-3 py-2 rounded-xl gtx-accent-bg text-xs font-bold">Mark resolved & notify user</button>`:`<div class="text-[10px] text-emerald-400 mt-2">Resolved: ${escapeHtml(r.resolutionNote||"")}</div>`}</div>`).join("")||'<div class="p-3 text-xs opacity-60">No reports.</div>';}
    };

    // Show an admin marker on public profile views for the two trusted administrator UIDs.
    const gtx18ProfileBase=window.openPublicProfile;
    window.openPublicProfile=async uid=>{await gtx18ProfileBase(uid);if(window.gtx18IsAdminUid(uid)){const h=document.querySelector("#gtx12ProfileModal h2");if(h&&!h.querySelector(".gtx18-profile-admin")){const b=document.createElement("span");b.className="gtx18-profile-admin ml-2 px-2 py-1 rounded-lg bg-purple-500/20 text-purple-300 text-[10px] font-black";b.textContent="ADMIN ✓";h.append(b);}}};

    document.title="GTX Messenger 2.1";
    // Update preloader and old privacy copy to accurately describe disclosed moderation.
    document.querySelectorAll("#preloaderScreen h1").forEach(el=>{if(!el.textContent.includes("1.8"))el.innerHTML='<span class="gtx-brand-highlight">GTX MESSENGER</span> 2.1';});

