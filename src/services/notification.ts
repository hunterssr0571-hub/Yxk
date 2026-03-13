import notifier from 'node-notifier';
import path from 'path';

export class NotificationService {
    send(title: string, message: string, url: string) {
        notifier.notify(
            {
                title: title,
                message: message,
                sound: true, // Only Notification Center or Windows Toasters
                wait: true, // Wait with callback, until user action is taken against notification
                open: url, // Open URL on click
            },
            function (error: any, response: any) {
                if (error) console.error(error);
            }
        );
        console.log(`[NOTIFICATION] ${title}: ${message}`);
    }
}
