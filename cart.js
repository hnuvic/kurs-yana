// Функции для работы с корзиной
const Cart = {
    // Получить корзину из localStorage
    getCart: function() {
        const cart = localStorage.getItem('cart');
        return cart ? JSON.parse(cart) : [];
    },

    // Сохранить корзину в localStorage
    saveCart: function(cart) {
        localStorage.setItem('cart', JSON.stringify(cart));
        this.updateCartCount();
    },

    // Добавить товар в корзину
    addItem: function(product) {
        const cart = this.getCart();
        const existingItem = cart.find(item => 
            item.id === product.id && 
            item.size === product.size && 
            item.color === product.color
        );

        if (existingItem) {
            existingItem.quantity += product.quantity || 1;
        } else {
            cart.push({
                ...product,
                quantity: product.quantity || 1,
                addedAt: new Date().toISOString()
            });
        }

        this.saveCart(cart);
        return cart;
    },

    // Удалить товар из корзины
    removeItem: function(itemId, size, color) {
        const cart = this.getCart();
        const filteredCart = cart.filter(item => 
            !(item.id === itemId && item.size === size && item.color === color)
        );
        this.saveCart(filteredCart);
        return filteredCart;
    },

    // Изменить количество товара
    updateQuantity: function(itemId, size, color, quantity) {
        const cart = this.getCart();
        const item = cart.find(item => 
            item.id === itemId && item.size === size && item.color === color
        );

        if (item) {
            if (quantity <= 0) {
                return this.removeItem(itemId, size, color);
            }
            item.quantity = quantity;
            this.saveCart(cart);
        }

        return cart;
    },

    // Очистить корзину
    clearCart: function() {
        localStorage.removeItem('cart');
        this.updateCartCount();
    },

    // Подсчитать общую сумму
    getTotal: function() {
        const cart = this.getCart();
        return cart.reduce((total, item) => {
            const price = parseInt(item.price.replace(/\s/g, '')) || 0;
            return total + (price * item.quantity);
        }, 0);
    },

    // Обновить счетчик товаров в корзине
    updateCartCount: function() {
        try {
            const cart = this.getCart();
            const count = cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
            const countElements = document.querySelectorAll('.cart-count');
            countElements.forEach(el => {
                if (count > 0) {
                    el.textContent = count;
                    el.style.display = 'flex';
                } else {
                    el.style.display = 'none';
                }
            });
        } catch (error) {
            console.error('Ошибка при обновлении счетчика корзины:', error);
        }
    }
};

// Инициализация при загрузке страницы
document.addEventListener('DOMContentLoaded', function() {
    Cart.updateCartCount();
    
    // Если мы на странице корзины, отображаем товары
    if (document.getElementById('cartItems')) {
        displayCart();
    }
});

// Отображение корзины
function displayCart() {
    const cart = Cart.getCart();
    const cartItemsContainer = document.getElementById('cartItems');
    const emptyCartMessage = document.getElementById('emptyCart');
    const cartContent = document.getElementById('cartContent');
    const totalElement = document.getElementById('totalPrice');

    if (cart.length === 0) {
        cartItemsContainer.innerHTML = '';
        if (emptyCartMessage) emptyCartMessage.style.display = 'block';
        if (cartContent) cartContent.style.display = 'none';
        if (totalElement) totalElement.textContent = '0 руб';
        return;
    }

    if (emptyCartMessage) emptyCartMessage.style.display = 'none';
    if (cartContent) cartContent.style.display = 'block';

    cartItemsContainer.innerHTML = cart.map((item, index) => {
        const price = parseInt(item.price.replace(/\s/g, '')) || 0;
        const itemTotal = price * item.quantity;
        
        // Получаем имя файла изображения из полного пути или используем дефолтное
        let imageSrc = item.image || 'avatar.png';
        // Если это полный URL, извлекаем только имя файла
        if (imageSrc.includes('/')) {
            imageSrc = imageSrc.split('/').pop();
        }
        
        return `
            <div class="cart-item" data-index="${index}">
                <div class="cart-item-image">
                    <img src="${imageSrc}" alt="${item.name}" onerror="this.src='avatar.png'">
                </div>
                <div class="cart-item-info">
                    <h3>${item.name}</h3>
                    <p class="cart-item-details">
                        <span>Размер: ${item.size || 'Не указан'}</span>
                        <span>Цвет: ${item.color || 'Не указан'}</span>
                    </p>
                    <p class="cart-item-price">${item.price} × ${item.quantity} = ${itemTotal.toLocaleString('ru-RU')} руб</p>
                </div>
                <div class="cart-item-controls">
                    <div class="quantity-controls">
                        <button onclick="changeQuantity(${index}, -1)" class="qty-btn">-</button>
                        <span class="quantity">${item.quantity}</span>
                        <button onclick="changeQuantity(${index}, 1)" class="qty-btn">+</button>
                    </div>
                    <button onclick="removeItem(${index})" class="remove-btn">Удалить</button>
                </div>
            </div>
        `;
    }).join('');

    const total = Cart.getTotal();
    if (totalElement) {
        totalElement.textContent = total.toLocaleString('ru-RU') + ' руб';
    }
}

// Изменить количество товара
function changeQuantity(index, change) {
    const cart = Cart.getCart();
    const item = cart[index];
    
    if (item) {
        const newQuantity = item.quantity + change;
        Cart.updateQuantity(item.id, item.size, item.color, newQuantity);
        displayCart();
    }
}

// Удалить товар
function removeItem(index) {
    const cart = Cart.getCart();
    const item = cart[index];
    
    if (item && confirm('Удалить товар из корзины?')) {
        Cart.removeItem(item.id, item.size, item.color);
        displayCart();
    }
}

// Очистить корзину
function clearCart() {
    if (confirm('Очистить всю корзину?')) {
        Cart.clearCart();
        displayCart();
    }
}

// Функция для добавления товара в корзину (вызывается со страниц товаров)
function addToCart(productData) {
    try {
        if (!productData) {
            console.error('addToCart: productData is required');
            return;
        }

        const product = {
            id: productData.id || Date.now().toString() + Math.random().toString(36).substr(2, 9),
            name: productData.name || 'Товар без названия',
            price: productData.price || '0',
            image: productData.image || 'avatar.png',
            size: productData.size || 'Не указан',
            color: productData.color || 'Не указан'
        };

        Cart.addItem(product);
        
        // Показываем уведомление
        if (typeof showNotification === 'function') {
            showNotification('Товар добавлен в корзину!');
        } else {
            console.log('Товар добавлен в корзину!');
        }
        
        // Обновляем кнопку
        if (productData.button) {
            productData.button.textContent = 'В корзине ✓';
            productData.button.classList.add('added');
            productData.button.style.backgroundColor = '#4CAF50';
        }
    } catch (error) {
        console.error('Ошибка при добавлении товара в корзину:', error);
        alert('Произошла ошибка при добавлении товара в корзину. Пожалуйста, попробуйте еще раз.');
    }
}

// Показать уведомление
function showNotification(message) {
    const notification = document.createElement('div');
    notification.className = 'cart-notification';
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.classList.add('show');
    }, 10);
    
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 2000);
}

// Экспорт для использования в других скриптах
if (typeof window !== 'undefined') {
    window.Cart = Cart;
    window.addToCart = addToCart;
    window.displayCart = displayCart;
    window.changeQuantity = changeQuantity;
    window.removeItem = removeItem;
    window.clearCart = clearCart;
    window.showNotification = showNotification;
}

