// Скрипт для проверки авторизации и обновления ссылки на аватар
document.addEventListener('DOMContentLoaded', function() {
    // Проверяем, авторизован ли пользователь
    const userId = localStorage.getItem('userId');
    
    // Находим все изображения аватара
    const avatarImages = document.querySelectorAll('img.avatar');
    
    avatarImages.forEach(img => {
        let link = null;
        
        // Проверяем, есть ли уже ссылка-родитель
        if (img.parentElement && img.parentElement.tagName === 'A') {
            link = img.parentElement;
        } else {
            // Создаем новую ссылку, если её нет
            link = document.createElement('a');
            img.parentElement.insertBefore(link, img);
            link.appendChild(img);
        }
        
        // Устанавливаем правильную ссылку в зависимости от авторизации
        if (userId) {
            link.href = 'profile.html';
            link.title = 'Личный кабинет';
        } else {
            link.href = 'entry.html';
            link.title = 'Вход';
        }
    });
    
    // Также обновляем ссылки, которые уже ведут на entry.html или profile.html
    const avatarLinks = document.querySelectorAll('a[href="entry.html"], a[href="profile.html"]');
    avatarLinks.forEach(link => {
        const hasAvatar = link.querySelector('img.avatar');
        if (hasAvatar) {
            if (userId) {
                link.href = 'profile.html';
                link.title = 'Личный кабинет';
            } else {
                link.href = 'entry.html';
                link.title = 'Вход';
            }
        }
    });
});

