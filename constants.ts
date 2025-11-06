export const AUTOEURO_API_BASE_URL = 'https://api.autoeuro.ru/api/v2/json';
export const AUTOEURO_API_KEY = 'YT0sumvXD2jf2GrVRkcinomGvAvnlnqTTyPNP8dCE21QmHga6NxXlLR0aslk';

export const ROSSKO_API_BASE_URL = 'http://api.rossko.ru';
export const ROSSKO_API_KEY1 = '71d481eb44ed17b30dbd53c9aae9b9ee';
export const ROSSKO_API_KEY2 = '3bacebf8463d76da5f3e8a277875d57b';


// These are example keys from the documentation. 
// In a real app, these should be managed securely and might be user-specific.
export const DEFAULT_DELIVERY_KEY = 'DG5WZPn05810Mv4YHAUlgA0vlUZgRhN04SG01sixtCpoTjC99FJ165xxzGta89mwhLNonRBxH1vlOg8rjL2xPxAdurElATA';

export const DELIVERY_OPTIONS: { [key: string]: string } = {
    'DG5WZPn05810Mv4YHAUlgA0vlUZgRhN04SG01sixtCpoTjC99FJ165xxzGta89mwhLNonRBxH1vlOg8rjL2xPxAdurElATA': 'Доставка. Московская обл, г Балашиха, мкр Железнодорожный, ул Пионерская, д 33',
    'ANOTHER_DELIVERY_KEY_EXAMPLE': 'Самовывоз. г. Москва, ул. Примерная, д. 1 (Пример)'
};

export const ROSSKO_ORDER_STATUSES: { [key: number]: string } = {
    0: 'Ждёт подтверждения',
    1: 'Комплектуется',
    2: 'Отгружено',
    3: 'Готово к отгрузке',
    5: 'Ожидаем поступление',
    6: 'На складе филиала',
    7: 'Нет в наличии',
    8: 'Отменён клиентом',
    9: 'Просрочен',
    31: 'Ожидаем товар на складе',
    32: 'Возврат на согласовании',
    33: 'Товар на экспертизе',
    34: 'Возврат отклонён',
    35: 'Возврат частично отклонён',
    36: 'Товар возвращён'
};