/* ==========================================================================
   THE WHISPERING PINES - CLIENT SIDE LOGIC (ENGLISH EDITION)
   Handles: header animations, online/offline connection states, pricing math,
   localStorage booking pipeline, modal triggers, and developer demo drawer.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // --- UI Elements ---
  const header = document.getElementById('header');
  const connectionBadge = document.getElementById('connection-badge');
  const connectionStatusText = document.getElementById('connection-status-text');
  
  // Demo Drawer Elements
  const demoConsoleToggle = document.getElementById('demo-console-toggle');
  const demoConsole = document.getElementById('demo-console');
  const testOfflineBtn = document.getElementById('test-offline-btn');
  
  // Booking Form & Price Calculator
  const bookingForm = document.getElementById('booking-form');
  const checkinInput = document.getElementById('checkin-date');
  const checkoutInput = document.getElementById('checkout-date');
  const guestSelect = document.getElementById('guest-count');
  
  const priceNightsLabel = document.getElementById('price-calc-nights');
  const priceNightsTotal = document.getElementById('price-calc-nights-total');
  const priceGrandTotal = document.getElementById('price-calc-grand-total');
  
  // Bookings List
  const offlineBookingsContainer = document.getElementById('offline-bookings-container');
  const bookingList = document.getElementById('booking-list');
  const clearBookingsBtn = document.getElementById('clear-bookings-btn');
  
  // Modal
  const successModal = document.getElementById('booking-success-modal');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalSummaryContent = document.getElementById('modal-summary-content');
  const modalSuccessMsg = document.getElementById('modal-success-msg');
  const modalTitleText = document.getElementById('modal-title-text');

  // --- Constants ---
  const NIGHTLY_RATE = 290;  // USD per night
  const CLEANING_FEE = 120;  // USD flat rate
  const SPECIAL_DISCOUNT = 50; // USD discount (static hosting savings passed down)
  let isSimulatingOffline = false;

  // ==========================================
  // 1. Header Scroll Animation
  // ==========================================
  const handleScroll = () => {
    if (window.scrollY > 50) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  };
  window.addEventListener('scroll', handleScroll);
  handleScroll(); // Initial check

  // ==========================================
  // 2. Service Worker Registration
  // ==========================================
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js')
        .then((reg) => console.log('[Service Worker] successfully registered with scope:', reg.scope))
        .catch((err) => console.error('[Service Worker] registration failed:', err));
    });
  }

  // ==========================================
  // 3. Demo Console Drawer Toggle
  // ==========================================
  demoConsoleToggle.addEventListener('click', (e) => {
    e.preventDefault();
    demoConsole.classList.toggle('hidden');
    demoConsoleToggle.textContent = demoConsole.classList.contains('hidden') 
      ? 'Show Demo Console' 
      : 'Hide Demo Console';
  });

  // ==========================================
  // 4. Online/Offline Connection Monitoring
  // ==========================================
  const updateConnectionStatus = () => {
    const isOnline = navigator.onLine && !isSimulatingOffline;
    
    if (isOnline) {
      connectionBadge.className = 'connection-badge online';
      connectionStatusText.textContent = 'Online';
      connectionBadge.setAttribute('title', 'Connection: Online');
      testOfflineBtn.textContent = 'Simulate Offline Mode';
      testOfflineBtn.classList.remove('btn-primary');
      testOfflineBtn.classList.add('btn-secondary-light');
    } else {
      connectionBadge.className = 'connection-badge offline';
      connectionStatusText.textContent = isSimulatingOffline ? 'Offline (Simulated)' : 'Offline / Cache';
      connectionBadge.setAttribute('title', 'Connection: Offline (Serving from cache)');
      testOfflineBtn.textContent = 'Return Online';
      testOfflineBtn.classList.add('btn-primary');
      testOfflineBtn.classList.remove('btn-secondary-light');
    }
  };

  window.addEventListener('online', updateConnectionStatus);
  window.addEventListener('offline', updateConnectionStatus);
  
  // Offline Simulation Action
  testOfflineBtn.addEventListener('click', () => {
    isSimulatingOffline = !isSimulatingOffline;
    updateConnectionStatus();
    
    if (isSimulatingOffline) {
      alert('Offline Simulation Active!\nThe browser now acts as if it is disconnected from the network. Static styles, layouts, and generated images will serve instantly from the Service Worker cache. Make a reservation to test the local caching queue!');
    } else {
      alert('Connection restored!\nYour local bookings are simulated to sync with the server database.');
    }
  });

  // Initial connection check
  updateConnectionStatus();

  // ==========================================
  // 5. Calendar Configuration & Stay Pricing
  // ==========================================
  const today = new Date();
  const formatIsoDate = (date) => date.toISOString().split('T')[0];
  
  checkinInput.min = formatIsoDate(today);
  
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  checkoutInput.min = formatIsoDate(tomorrow);

  // Sync Checkout date to follow Checkin date
  checkinInput.addEventListener('change', () => {
    const checkinDate = new Date(checkinInput.value);
    if (!isNaN(checkinDate)) {
      const minCheckout = new Date(checkinDate);
      minCheckout.setDate(minCheckout.getDate() + 1);
      checkoutInput.min = formatIsoDate(minCheckout);
      
      // Reset checkout if invalid
      if (new Date(checkoutInput.value) <= checkinDate) {
        checkoutInput.value = formatIsoDate(minCheckout);
      }
    }
    calculatePrice();
  });

  checkoutInput.addEventListener('change', calculatePrice);

  function calculatePrice() {
    const checkinDate = new Date(checkinInput.value);
    const checkoutDate = new Date(checkoutInput.value);

    if (isNaN(checkinDate) || isNaN(checkoutDate) || checkoutDate <= checkinDate) {
      priceNightsLabel.textContent = '0 nights at $290 / night';
      priceNightsTotal.textContent = '$0';
      priceGrandTotal.textContent = '$0';
      return 0;
    }

    const timeDiff = checkoutDate.getTime() - checkinDate.getTime();
    const nights = Math.ceil(timeDiff / (1000 * 3600 * 24));
    
    const totalNightsPrice = nights * NIGHTLY_RATE;
    const finalPrice = totalNightsPrice + CLEANING_FEE - SPECIAL_DISCOUNT;
    
    // Update Pricing Labels
    priceNightsLabel.textContent = `${nights} night${nights > 1 ? 's' : ''} at $${NIGHTLY_RATE} / night`;
    priceNightsTotal.textContent = `$${totalNightsPrice.toLocaleString('en-US')}`;
    priceGrandTotal.textContent = `$${finalPrice.toLocaleString('en-US')}`;

    return {
      nights,
      totalPrice: finalPrice
    };
  }

  // ==========================================
  // 6. Booking Storage Pipeline (LocalStorage)
  // ==========================================
  const getBookingsFromStorage = () => {
    const raw = localStorage.getItem('whispering_pines_bookings');
    return raw ? JSON.parse(raw) : [];
  };

  const saveBookingsToStorage = (bookings) => {
    localStorage.setItem('whispering_pines_bookings', JSON.stringify(bookings));
  };

  const renderBookingsList = () => {
    const bookings = getBookingsFromStorage();
    
    if (bookings.length === 0) {
      offlineBookingsContainer.classList.add('hidden');
      return;
    }

    offlineBookingsContainer.classList.remove('hidden');
    bookingList.innerHTML = '';

    bookings.forEach((booking) => {
      const card = document.createElement('div');
      card.className = 'booking-item-card';
      
      const isOfflineSaved = booking.status === 'offline';
      const statusBadge = isOfflineSaved 
        ? `<span class="b-item-offline-tag">Pending Sync (Cached)</span>`
        : `<span class="b-item-offline-tag" style="background-color:rgba(59, 178, 115, 0.1);color:var(--success)">Confirmed & Synced</span>`;

      card.innerHTML = `
        <div class="b-item-details">
          <div class="b-item-dates">${booking.checkin} &rarr; ${booking.checkout}</div>
          <div class="b-item-guests">${booking.guests} Guest${booking.guests > 1 ? 's' : ''} &bull; ${booking.nights} Night${booking.nights > 1 ? 's' : ''}</div>
          ${statusBadge}
        </div>
        <div class="b-item-price-badge">
          <div class="b-item-price">$${booking.price.toLocaleString('en-US')}</div>
          <span style="font-size:0.75rem;color:var(--text-secondary)">ID: ${booking.id}</span>
        </div>
      `;
      bookingList.appendChild(card);
    });
  };

  // Form Submit Handler
  bookingForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const priceInfo = calculatePrice();
    if (!priceInfo || priceInfo.nights <= 0) {
      alert('Please select valid check-in and check-out dates.');
      return;
    }

    const checkin = checkinInput.value;
    const checkout = checkoutInput.value;
    const guests = guestSelect.value;
    const isOnline = navigator.onLine && !isSimulatingOffline;
    
    // Generate simulated confirmation ID
    const bookingId = 'WP-' + Math.floor(100000 + Math.random() * 900000);
    const newBooking = {
      id: bookingId,
      checkin,
      checkout,
      guests,
      nights: priceInfo.nights,
      price: priceInfo.totalPrice,
      status: isOnline ? 'synced' : 'offline',
      timestamp: new Date().toISOString()
    };

    // Save to storage
    const bookings = getBookingsFromStorage();
    bookings.unshift(newBooking);
    saveBookingsToStorage(bookings);

    // Trigger Success UI (Modal)
    showSuccessModal(newBooking, isOnline);
    
    // Reset Form
    bookingForm.reset();
    calculatePrice();
    
    // Render list
    renderBookingsList();
  });

  // Clear Bookings Event
  clearBookingsBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear your local booking history?')) {
      localStorage.removeItem('whispering_pines_bookings');
      renderBookingsList();
    }
  });

  // Modal Control Actions
  const closeModal = () => {
    successModal.classList.add('hidden');
  };
  
  modalCloseBtn.addEventListener('click', closeModal);
  successModal.addEventListener('click', (e) => {
    if (e.target === successModal) closeModal();
  });

  function showSuccessModal(booking, isOnline) {
    if (isOnline) {
      modalTitleText.textContent = 'Booking Confirmed!';
      modalSuccessMsg.innerHTML = `Your reservation has been processed successfully. Since your connection is online, the booking has been synced with our central reservation logs.`;
    } else {
      modalTitleText.textContent = 'Booking Cached (Offline)';
      modalSuccessMsg.innerHTML = `<strong>Offline reservation registered!</strong> You are currently offline. We have securely saved your stay parameters to the browser's local cache. It will automatically sync as soon as a network connection is established.`;
    }

    modalSummaryContent.innerHTML = `
      <div class="modal-summary-item">
        <span>Check-In</span>
        <span>${booking.checkin}</span>
      </div>
      <div class="modal-summary-item">
        <span>Check-Out</span>
        <span>${booking.checkout}</span>
      </div>
      <div class="modal-summary-item">
        <span>Guests</span>
        <span>${booking.guests} Guest${booking.guests > 1 ? 's' : ''}</span>
      </div>
      <div class="modal-summary-item">
        <span>Nights</span>
        <span>${booking.nights} Night${booking.nights > 1 ? 's' : ''}</span>
      </div>
      <div class="modal-summary-item">
        <span style="font-weight:600;color:var(--text-primary)">Total Price</span>
        <span style="font-weight:600;color:var(--accent-gold)">$${booking.price.toLocaleString('en-US')}</span>
      </div>
    `;

    successModal.classList.remove('hidden');
  }

  // Initial draw of bookings list
  renderBookingsList();
});
